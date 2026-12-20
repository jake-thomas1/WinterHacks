import { defineBackend } from '@aws-amplify/backend';
import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import { AttributeType, BillingMode, StreamViewType, Table } from 'aws-cdk-lib/aws-dynamodb';
import { EventBus, Rule, Schedule } from 'aws-cdk-lib/aws-events';
import { LambdaFunction } from 'aws-cdk-lib/aws-events-targets';
import { CfnFunction } from 'aws-cdk-lib/aws-lambda';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { computeWindows } from './functions/compute-windows/resource';
import { getDashboard } from './functions/get-dashboard/resource';
import { ingestModel } from './functions/ingest-model/resource';
import { ingestStations } from './functions/ingest-stations/resource';
import { EVENTS } from './functions/shared/constants';

/**
 * Clear Air Window backend (AWS Amplify Gen 2, code-first).
 *
 *   EventBridge rule (every 15 min) ──► ingest-stations ─┐
 *   EventBridge rule (hourly)       ──► ingest-model ────┤ airdata.ingested
 *                                                        ▼ (custom bus)
 *                                       compute-windows ──► windows.updated
 *                                              │
 *                                              ▼
 *                                         DynamoDB ◄── get-dashboard ◄── AppSync ◄── web app
 */
const backend = defineBackend({ auth, data, ingestStations, ingestModel, computeWindows, getDashboard });

// Amplify generates a 1536 MiB CDK handler to upload the model introspection
// assets. The Mumbai deployment account limits Lambda functions to 512 MiB.
for (const resource of Stack.of(backend.data.resources.graphqlApi).node.findAll()) {
  if (resource instanceof CfnFunction && resource.node.scope?.node.id.startsWith('Custom::CDKBucketDeployment')) {
    if (typeof resource.memorySize === 'number' && resource.memorySize > 512) {
      resource.memorySize = 512;
    }
  }
}

const fns = {
  ingestStations: backend.ingestStations.resources.lambda,
  ingestModel: backend.ingestModel.resources.lambda,
  computeWindows: backend.computeWindows.resources.lambda,
  getDashboard: backend.getDashboard.resources.lambda,
};

// The table, bus and rules live in the functions' own stack: rules reference the functions and
// the functions reference the table, so separate stacks would depend on each other in a cycle.
const stack = Stack.of(fns.computeWindows);

/** Single table; item layout documented in amplify/functions/shared/pipeline.ts. */
const airTable = new Table(stack, 'AirTable', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
  stream: StreamViewType.NEW_AND_OLD_IMAGES,
  // Hackathon project: tearing down a sandbox should not leave a table behind.
  removalPolicy: RemovalPolicy.DESTROY,
});

/** Custom bus: ingest Lambdas emit `airdata.ingested`, compute emits `windows.updated`. */
const clearAirBus = new EventBus(stack, 'ClearAirBus');

for (const [name, fn] of Object.entries(fns)) {
  backend[name as keyof typeof fns].addEnvironment('AIR_TABLE_NAME', airTable.tableName);
  if (name === 'getDashboard') airTable.grantReadData(fn);
  else {
    airTable.grantReadWriteData(fn);
    backend[name as keyof typeof fns].addEnvironment('CLEAR_AIR_BUS_NAME', clearAirBus.eventBusName);
    clearAirBus.grantPutEventsTo(fn);
  }
}

new Rule(stack, 'IngestStationsEvery15Min', {
  description: 'Clear Air Window: pull nearby OpenAQ station readings',
  schedule: Schedule.rate(Duration.minutes(15)),
  targets: [new LambdaFunction(fns.ingestStations, { retryAttempts: 2 })],
});

new Rule(stack, 'IngestModelHourly', {
  description: 'Clear Air Window: pull the Open-Meteo air-quality and weather forecast',
  schedule: Schedule.rate(Duration.hours(1)),
  targets: [new LambdaFunction(fns.ingestModel, { retryAttempts: 2 })],
});

new Rule(stack, 'ComputeOnIngest', {
  description: 'Clear Air Window: recompute estimates and windows whenever new data lands',
  eventBus: clearAirBus,
  eventPattern: { source: [EVENTS.ingested.source], detailType: [EVENTS.ingested.detailType] },
  targets: [new LambdaFunction(fns.computeWindows, { retryAttempts: 2 })],
});

backend.addOutput({
  custom: {
    airTableName: airTable.tableName,
    clearAirBusName: clearAirBus.eventBusName,
    region: stack.region,
  },
});
