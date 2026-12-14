import type { IncomingMessage, ServerResponse } from 'node:http';
export interface CurveOptions {
  endpoint?: string;
  apiKey?: string;
  serviceName?: string;
  exportIntervalMs?: number;
  exportTimeoutMs?: number;
  /** Maximum distinct route/method/status combinations per process. Default 500. */
  maxSeries?: number;
  ignoredPaths?: string[];
  allowInsecure?: boolean;
  routeResolver?: (request: IncomingMessage, response: ServerResponse) => string | undefined;
  onError?: (error: CurveExportError) => void;
}
export interface CurveStatus {
  active: boolean;
  serviceName: string;
  observedRequests: number;
  trackedSeries: number;
  overflowRequests: number;
  exportedBatches: number;
  failedBatches: number;
  lastSuccessAt: string | null;
  lastErrorCode: 'CURVE_EXPORT_FAILED' | null;
}
export interface CurveHandle {
  getStatus(): CurveStatus;
  flush(): Promise<CurveStatus>;
  shutdown(): Promise<void>;
}
export declare class CurveConfigError extends Error { readonly code: 'CURVE_CONFIG_INVALID'; }
export declare class CurveExportError extends Error { readonly code: 'CURVE_EXPORT_FAILED'; }
export declare function initCurve(options?: CurveOptions): CurveHandle;
