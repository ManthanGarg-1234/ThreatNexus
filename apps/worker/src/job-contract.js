import { UnrecoverableError } from 'bullmq';

const EVENT_TYPE_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*\.v[1-9]\d*$/i;
const AGGREGATE_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/i;
const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @typedef {object} WorkerEvent
 * @property {string} eventId
 * @property {string} eventType
 * @property {string} aggregateType
 * @property {string} aggregateId
 * @property {Record<string, unknown>} payload
 * @property {string} occurredAt
 */

/**
 * @param {unknown} job
 * @returns {WorkerEvent}
 */
export function validateWorkerJob(job) {
  if (!job || typeof job !== 'object' || !('data' in job)) {
    throw new UnrecoverableError('Queue job is missing its event envelope.');
  }

  const queueJob = /** @type {{ id?: unknown, name?: unknown, data?: unknown }} */ (job);
  const data = queueJob.data;

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new UnrecoverableError('Queue job event data must be an object.');
  }

  const event = /** @type {Record<string, unknown>} */ (data);

  if (
    typeof event.eventId !== 'string' ||
    !UUID_V7_PATTERN.test(event.eventId) ||
    queueJob.id !== event.eventId
  ) {
    throw new UnrecoverableError('Queue job must use its UUIDv7 event ID as its stable job ID.');
  }

  if (
    typeof event.eventType !== 'string' ||
    !EVENT_TYPE_PATTERN.test(event.eventType) ||
    queueJob.name !== event.eventType
  ) {
    throw new UnrecoverableError('Queue job event type is missing, unversioned, or inconsistent.');
  }

  if (
    typeof event.aggregateType !== 'string' ||
    !AGGREGATE_PATTERN.test(event.aggregateType) ||
    typeof event.aggregateId !== 'string' ||
    event.aggregateId.trim() === '' ||
    event.aggregateId.length > 200
  ) {
    throw new UnrecoverableError('Queue job aggregate metadata is invalid.');
  }

  if (
    typeof event.occurredAt !== 'string' ||
    Number.isNaN(Date.parse(event.occurredAt)) ||
    !event.payload ||
    typeof event.payload !== 'object' ||
    Array.isArray(event.payload) ||
    (Object.getPrototypeOf(event.payload) !== Object.prototype &&
      Object.getPrototypeOf(event.payload) !== null)
  ) {
    throw new UnrecoverableError('Queue job payload or occurrence time is invalid.');
  }

  return /** @type {WorkerEvent} */ (event);
}
