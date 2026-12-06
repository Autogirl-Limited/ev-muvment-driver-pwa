export type ApiEnvelope<T> = {
  status: "success" | "error";
  message: string;
  data: T | null;
  error: {
    code: string;
    details: { field: string; issue: string }[] | null;
  } | null;
};

export type VirtualAccount = {
  /** The gateway behind this account: MONNIFY, or PAYSTACK for the Wema Bank one. */
  provider?: string;
  account_name: string;
  account_number: string;
  bank_name: string;
  currency: string;
  status: string;
  banks?: { bank_name: string; account_number: string }[];
};

export type Vehicle = {
  name: string;
  plate_number: string;
  location_state: string;
  vehicle_type?: { name: string } | null;
  vehicle_make?: { name: string };
  vehicle_model?: { name: string };
  pick_up_window?: { start_time: string; end_time: string } | null;
  drop_off_window?: { start_time: string; end_time: string } | null;
};

export type TwoFactorMethod = "EMAIL_OTP" | "TOTP";

/** The sign-in error `code` that tells the login page to ask for a second factor. */
export const TWO_FACTOR_REQUIRED = "two_factor_required";

/** A sign-in waiting on a second factor. The challenge token itself never leaves the server. */
export type LoginChallenge = {
  /** The method to ask for now; for EMAIL_OTP the code has already been sent. */
  method: TwoFactorMethod;
  /** Every method the driver can finish with, current one first. */
  available_methods: TwoFactorMethod[];
};

/** One entry of `GET /auth/2fa/methods`. */
export type TwoFactorMethodOption = {
  method: TwoFactorMethod;
  label: string;
  /** An admin offers it. If false, hide setup; turning it off is still allowed. */
  is_available: boolean;
  /** The driver has set it up and switched it on. */
  is_enrolled: boolean;
  /** Asked for first at sign-in. */
  is_preferred: boolean;
};

export type TwoFactorMethods = {
  /** What sign-in will actually ask for first; `null` means password only. */
  preferred_method: TwoFactorMethod | null;
  methods: TwoFactorMethodOption[];
};

export type TotpSetup = { secret: string; otpauth_url: string };

export type LoginData = {
  status: "success";
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  has_changed_temporary_password: boolean;
  dva_stats_date: string | null;
  dva_total_amount_received: number | null;
  dva_transaction_count: number | null;
  user: {
    id: string;
    first_name: string;
    last_name: string;
    username: string;
    email: string | null;
    phone_number: string | null;
    ev_wallet_balance: number;
    shift: boolean;
    two_factor_enabled?: boolean;
    totp_enabled?: boolean;
    preferred_two_factor_method?: TwoFactorMethod | null;
    virtual_account?: VirtualAccount | null;
    virtual_accounts?: VirtualAccount[];
    vehicle?: Vehicle | null;
  };
  virtual_account: VirtualAccount | null;
  /** Every account the driver can be paid into, one per gateway, primary (`virtual_account`) first. */
  virtual_accounts?: VirtualAccount[];
  vehicle: Vehicle | null;
};

/** What the browser is allowed to see — everything from login except the tokens. */
export type DriverProfile = Omit<LoginData, "access_token" | "refresh_token" | "token_type" | "status">;

export type FieldErrors = Record<string, string>;

export type DvaStats = {
  date_from: string | null;
  date_to: string | null;
  total_amount_received: number;
  transaction_count: number;
};

export type WalletStats = {
  wallet_balance: number;
  current_rate_per_kwh: number;
  wallet_balance_kwh: number;
  pending_amount: number;
  pending_count: number;
};

export type ChargeStats = {
  date_from: string | null;
  date_to: string | null;
  total_amount_spent: number;
  session_count: number;
};

export type ChecklistPhaseName = "PICK_UP" | "DROP_OFF";
export type ChecklistWindow = { start_time: string; end_time: string };

export type ImageType = "FRONT" | "REAR" | "LEFT" | "RIGHT" | "DASHBOARD";

export type DashboardWarning = { code: string; label: string; severity: "INFO" | "WARNING" | "CRITICAL" };

export type DashboardReading = {
  is_electric?: boolean | null;
  odometer_km?: number | null;
  battery_percent?: number | null;
  range_km?: number | null;
  is_charging?: boolean | null;
  fuel_level_percent?: number | null;
  warnings?: DashboardWarning[] | null;
};

export type ChecklistImage = {
  image_type: ImageType;
  url: string | null;
  analysis: { image_valid: boolean | null; image_issue: string | null; condition: string | null } | null;
};

export type DailyChecklist = {
  id: string;
  phase: ChecklistPhaseName;
  status: "IN_PROGRESS" | "SUBMITTED";
  checklist_date: string;
  started_at: string | null;
  submitted_at: string | null;
  window: ChecklistWindow;
  expected_location: { address: string | null; radius_meters: number } | null;
  images: ChecklistImage[];
  missing_images: ImageType[];
  analysis: { status: "NOT_STARTED" | "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED"; error: string | null };
  dashboard: { effective: DashboardReading | null; driver_edits: DashboardReading | null; driver_edited_at: string | null } | null;
  condition: { status: "GOOD" | "NOT_GOOD" | "UNCLEAR"; summary: string | null } | null;
  comparison: {
    verdict: "NO_CHANGE" | "MINOR_CHANGES" | "NEW_DAMAGE" | "UNCLEAR" | null;
    new_damage: { side: string; type: string; severity: string; description: string }[];
    notes: string | null;
    dashboard_changes: { distance_driven_km?: number | null; battery_percent_change?: number | null } | null;
  } | null;
  flags: { code: string; severity: "INFO" | "WARNING" | "CRITICAL"; message: string }[];
};

export type UploadTarget = {
  image_type: ImageType;
  object_key: string;
  upload_url: string;
  method: string;
  headers: Record<string, string>;
};

export type ChecklistPhase = {
  phase: ChecklistPhaseName;
  state: "UPCOMING" | "OPEN" | "CLOSED";
  window: ChecklistWindow;
  location: { address: string | null; latitude: number; longitude: number; radius_meters: number } | null;
  can_start: boolean;
  checklist: DailyChecklist | null;
};

export type PaymentHoldDay = {
  hold_id: string;
  variance_date: string;
  bolt_cash: number;
  dva_amount: number;
  shortfall: number;
  cash_rides: number;
};

/** Set while the driver paid in less than the cash they collected on Bolt: the pick-up stays locked until they pay the balance in (unlocks automatically) or an admin authorises them. */
export type PaymentHold = {
  owed: number;
  paid_since: number;
  remaining: number;
  /** Paid in full - the unlock is a moment away. */
  covered: boolean;
  held_since: string;
  days: PaymentHoldDay[];
};

export type TodayChecklists = {
  checklist_date: string;
  server_time: string;
  vehicle: { id: string; name: string; plate_number: string } | null;
  required_images: string[];
  phases: ChecklistPhase[];
  payment_hold?: PaymentHold | null;
};

export type PickupRequest = {
  id: string;
  requested_date: string;
  requested_start_time: string;
  requested_end_time: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_notes: string | null;
  created_at: string;
};

export type PickupRequestInput = {
  requested_start_time: string;
  requested_end_time: string;
  reason: string;
};

export type Paginated<T> = { items: T[] };

export type NotificationPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type AppNotification = {
  id: string;
  created_at: string;
  title: string;
  description: string;
  priority: NotificationPriority;
  web_url: string | null;
  mobile_app_url: string | null;
  is_read: boolean;
};

export type Page<T> = {
  items: T[];
  pagination: { page: number; page_size: number; total_items: number; total_pages: number; has_next: boolean; has_prev: boolean };
};

export type DvaTransaction = {
  id: string;
  amount: number;
  currency: string;
  payer_name: string | null;
  payer_account_number: string | null;
  payer_bank_name: string | null;
  narration: string | null;
  transaction_reference: string;
  payment_reference: string | null;
  paid_at: string;
  created_at: string;
};

export type ChargerInfo = {
  charger_id: string;
  location_name: string | null;
  connector_type: string | null;
  power_kw: number | null;
  connectors: { connector_id: string; available: boolean }[];
};

export type ChargeQuote = {
  charger_id: string;
  connector_id: string;
  fleet_driver?: boolean;
  /** A manual charger: an on-site operator sends the price later (see ManualChargeSession). */
  awaiting_operator_quote?: boolean;
  /** Set for manual chargers; the id to wait on and later pay with. */
  session_id?: string | null;
  /** Null while waiting for an operator's price. */
  quoted_amount: number | null;
  /** Energy a full charge needs, in kWh. */
  kwh_needed?: number | null;
  /** This charger's own ₦/kWh price, which can differ from the platform rate. */
  price_per_kwh?: number | null;
  currency: string;
  sub_wallet_balance: number;
  soc_percent: number | null;
  vehicle_model: string | null;
};

export type ChargeStarted = { session_id: string; debited: number; remaining_balance: number };

/** STARTED while the car charges; the server records how it ended once the provider reports back. */
export type ChargeSessionStatus = "STARTED" | "COMPLETED" | "INTERRUPTED";

export type ChargeSession = {
  id: string;
  created_at: string;
  updated_at?: string;
  lotgrids_session_id: string | null;
  charger_id: string;
  connector_id: string;
  amount: number;
  remaining_balance: number | null;
  energy_kwh: number | null;
  status?: ChargeSessionStatus | null;
  /** Naira of energy the charger actually delivered, once the session has ended. */
  actual_dispensed_value?: number | null;
  /** Naira returned to the wallet because the charger delivered less than was paid. */
  refund_amount?: number | null;
  ended_at?: string | null;
};

/** A manual charger's pending session, from `charge_session.quoted` or `GET /charging-sessions/manual/{id}`. */
export type ManualChargeSession = {
  session_id: string;
  charger_id: string;
  connector_id: string;
  /** "QUOTED" once the operator has priced it; anything else means still waiting. */
  status: string;
  quoted_amount: number | null;
  price_per_kwh: number | null;
  kwh_needed: number | null;
  /** The price can be paid until then (5 minutes after quoting). */
  expires_at: string | null;
};

export type ChargeConfirmed = { session_id: string; status: string; confirmed_amount: number; remaining_balance: number };

export type WalletAllocation = {
  id: string;
  created_at: string;
  type: "PAID_TOPUP" | "FREE_GRANT";
  status: "PENDING_PAYMENT" | "AWAITING_ALLOCATION" | "COMPLETED" | "CANCELLED" | "EXPIRED";
  amount: number;
  rate_per_kwh: number;
  kwh_equivalent: number;
  checkout_account_number: string | null;
  checkout_account_name: string | null;
  checkout_bank_name: string | null;
  checkout_expires_at: string | null;
  paid_at: string | null;
  notes: string | null;
};

export type TopupPreview = { amount: number; rate_per_kwh: number; kwh_equivalent: number };

/* ------------------------------------------------------------------ */
/* Leaderboard - ranked on transaction counts only, never amounts       */
/* ------------------------------------------------------------------ */
export type LeaderboardEntry = {
  rank: number; // tied drivers share a rank
  user_id: string;
  display_name: string; // "Chidi O."
  username: string;
  transaction_count: number;
  last_transaction_at: string;
  is_me: boolean;
};

export type MyStanding = {
  rank: number | null; // null = no transactions that day, not on the board
  transaction_count: number;
  behind_leader: number;
  behind_next: number | null;
};

export type Leaderboard = {
  date: string; // YYYY-MM-DD, Nigeria calendar day
  generated_at: string;
  is_today: boolean;
  entries: LeaderboardEntry[];
  ranked_drivers: number;
  total_transactions: number;
  me: MyStanding;
};

/** WebAuthn options from the API for the browser, plus the id to send back with the answer. */
export type PasskeyOptions = { challenge_id: string; options: Record<string, unknown> };

/** One device set up for fingerprint / face sign-in. */
export type Passkey = { id: string; name: string; created_at: string; last_used_at: string | null };

/** Whether the driver's BVN / NIN is on file. The numbers themselves are never sent back. */
export type KycStatus = {
  has_bvn: boolean;
  has_nin: boolean;
  has_kyc: boolean;
};
