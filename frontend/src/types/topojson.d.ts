/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
declare module 'topojson-client' {
  import type { FeatureCollection } from 'geojson';

  export function feature<P = Record<string, any>>(
    topology: unknown,
    object: unknown
  ): FeatureCollection<any, P>;

  export function mesh(
    topology: unknown,
    object?: unknown,
    filter?: (a: unknown, b: unknown) => boolean
  ): unknown;

  export function merge(
    topology: unknown,
    objects: unknown[]
  ): unknown;
}
