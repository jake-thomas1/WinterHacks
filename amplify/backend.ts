import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy, Stack } from 'aws-cdk-lib';
import { AttributeType, BillingMode, StreamViewType, Table } from 'aws-cdk-lib/aws-dynamodb';
import { EventBus } from 'aws-cdk-lib/aws-events';
import { auth } from './auth/resource';

/**
 * Clear Air Window backend (AWS Amplify Gen 2, code-first).
 *
 * Phase 0: auth + the single-table time-series store + the custom event bus.
 * Phase 2 adds the ingest/compute Lambdas, EventBridge schedules and the
 * AppSync custom queries on top of these resources.
 */
const backend = defineBackend({ auth });

const airStack = backend.createStack('AirData');

/**
 * Single-table design. Keys:
 *   STATION#<id>        / TS#<iso>   raw + humidity-corrected reading (station-reported time)
 *   MODEL#<lat,lon>     / TS#<iso>   forecast hour from Open-Meteo
 *   GROUND#<id>         / EST#<iso>  fused estimate + evidence
 *   WINDOWS#<campus>    / RUN#<iso>  ranked practice windows
 *   CONFIG              / PARAMS     estimator parameters (tuned by backtest)
 *   SUB#<email>         / ...        alert subscriptions (Tier 2)
 * Raw readings carry a `ttl` (epoch seconds, 14 days) so the table stays small.
 */
const airTable = new Table(airStack, 'AirTable', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
  stream: StreamViewType.NEW_AND_OLD_IMAGES,
  // Hackathon project: tearing down a sandbox should not leave a table behind.
  removalPolicy: RemovalPolicy.DESTROY,
});

/** Custom bus: ingest Lambdas emit `airdata.ingested`, compute emits `windows.updated`. */
const clearAirBus = new EventBus(airStack, 'ClearAirBus');

backend.addOutput({
  custom: {
    airTableName: airTable.tableName,
    clearAirBusName: clearAirBus.eventBusName,
    region: Stack.of(airStack).region,
  },
});
