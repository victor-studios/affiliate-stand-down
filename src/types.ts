/** What kind of service a data entry describes. */
export type NetworkType = "network" | "cashback" | "coupon" | "generic";

/** One entry of `data/networks.json`. */
export interface NetworkEntry {
  /** Stable lowercase id, e.g. "awin". Reported on every signal. */
  id: string;
  /** Human-readable name. */
  name: string;
  type: NetworkType;
  /** Click-ID query parameter names, lowercase. Matched case-insensitively. */
  params: string[];
  /** Redirect or site domains, bare and lowercase. Subdomains match too. */
  hosts: string[];
  /** Optional public page documenting the parameter or host. */
  source?: string;
}

/** The shape of `data/networks.json`. */
export interface NetworkData {
  version: 1;
  networks: NetworkEntry[];
}

/** Evidence that another affiliate, cashback or coupon service referred this visit. */
export type ReferralSignal =
  | {
      kind: "param";
      /** Network id from the data file, or "generic". */
      network: string;
      /** Parameter name, lowercased. */
      name: string;
      /** Parameter value as found on the URL. */
      value: string;
    }
  | {
      kind: "referrer";
      network: string;
      /** Referrer host, lowercased, without a leading "www.". */
      host: string;
    };
