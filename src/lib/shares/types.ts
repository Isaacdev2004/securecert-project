export type ShareRecord = {
  id: string;
  token: string;
  /** Ledger / passport credential id when known */
  credentialId: string | null;
  did: string;
  revealedFields: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  maxViews: number;
  viewCount: number;
  createdAt: string;
};

export type ShareResolveFailure =
  | "NOT_FOUND"
  | "REVOKED"
  | "EXPIRED"
  | "EXHAUSTED";

export type CreateShareInput = {
  did: string;
  credentialId?: string | null;
  revealedFields: string[];
  maxViews?: number;
  expiresInDays?: number | null;
};
