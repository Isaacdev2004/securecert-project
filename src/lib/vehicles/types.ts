export type VehicleStatus =
  | "PENDING_PAYMENT"
  | "ACTIVE"
  | "STOLEN"
  | "REVOKED";

export type VehicleTransfer = {
  at: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  toName: string;
};

export type VehiclePersona = "OWNER" | "DEALER" | "INSURER";
export type VehicleCurrency = "NGN" | "USD";

export type VehicleForm = {
  certificateNumber: string;
  pocVid: string;
  registrationNumber: string;
  plate: string;
  previousNumber: string;
  make: string;
  model: string;
  color: string;
  state: string;
  country: string;
  vehicleType: string;
  chassisNumber: string;
  engineNumber: string;
  registrationDate: string;
  expiryDate: string;
  ownerName: string;
  ownerAddress: string;
  persona: VehiclePersona;
};

export type VehicleRecord = VehicleForm & {
  id: string;
  did: string;
  vin: string;
  ownerEmail: string;
  ownerUserId: string;
  status: VehicleStatus;
  paystackRef: string | null;
  paidAt: string | null;
  amountNgn: number;
  amountUsd: number;
  currency: VehicleCurrency;
  createdAt: string;
  updatedAt: string;
  transfers: VehicleTransfer[];
};

export type PublicVehicleLookup = {
  found: boolean;
  vin?: string;
  plate?: string;
  make?: string;
  model?: string;
  color?: string;
  state?: string;
  status?: VehicleStatus;
  ownerHint?: string;
  did?: string;
  expiryDate?: string;
  lastTransferAt?: string | null;
  message: string;
  safeToBuy: boolean | null;
  locked?: boolean;
};
