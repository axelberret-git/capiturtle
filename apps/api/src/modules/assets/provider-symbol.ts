import type { ProviderSymbolStatus } from '@capiturtle/shared';

/**
 * A place of listing: its OpenFIGI exchange code, its ISO 10383 MIC and the
 * suffix Alpha Vantage appends to the ticker.
 *
 * Sources:
 * - exchange codes: OpenFIGI's table, https://www.openfigi.com/about/exchange-codes
 *   ("FP | Euronext Paris SE", "NA | Euronext Amsterdam"). Beware of look-alikes:
 *   "PA" is Pakistan and "AS" is Buenos Aires, never Euronext.
 * - suffixes: only a suffix seen in a real Alpha Vantage response is
 *   `suffixVerified`. Alpha Vantage does not document its suffixes.
 */
interface Place {
  name: string;
  openFigiExchCode: string;
  mic: string;
  providerSuffix: string;
  /** False: the derived symbol stays `to_verify` until a symbol search confirms it. */
  suffixVerified: boolean;
}

/** The single table to extend when a new place is supported. */
export const PLACES: readonly Place[] = [
  {
    name: 'Euronext Paris',
    openFigiExchCode: 'FP',
    mic: 'XPAR',
    providerSuffix: '.PAR',
    // Seen in a real SYMBOL_SEARCH response: "SPEA.PAR", region "Paris" (CAP-25 fixtures).
    suffixVerified: true,
  },
  {
    name: 'Euronext Amsterdam',
    openFigiExchCode: 'NA',
    mic: 'XAMS',
    // TODO(CAP-35): confirm ".AMS" with one SYMBOL_SEARCH on an Amsterdam listing,
    // then set suffixVerified to true. Not documented, not observed yet.
    providerSuffix: '.AMS',
    suffixVerified: false,
  },
];

export interface DerivedProviderSymbol {
  /** Null when the place is unknown. */
  mic: string | null;
  /** Null when no symbol can be built: unknown place or unusable ticker. */
  providerSymbol: string | null;
  status: ProviderSymbolStatus;
}

// Tickers are letters and digits, with an optional dot or dash (e.g. "BRK.B").
const TICKER_FORMAT = /^[A-Z0-9]+(?:[.-][A-Z0-9]+)*$/;

function findPlace(exchangeCode: string): Place | undefined {
  const code = exchangeCode.trim().toUpperCase();
  return PLACES.find((place) => place.openFigiExchCode === code || place.mic === code);
}

/**
 * Builds the Alpha Vantage symbol (e.g. `CW8.PAR`) from a ticker and a place,
 * given as an OpenFIGI exchange code (`FP`) or a MIC (`XPAR`). Pure: no network,
 * no database, never throws. Anything it cannot convert is `to_verify`.
 */
export function deriveProviderSymbol(
  ticker: string | null | undefined,
  exchangeCode: string | null | undefined,
): DerivedProviderSymbol {
  const place = exchangeCode ? findPlace(exchangeCode) : undefined;
  const mic = place?.mic ?? null;
  const normalizedTicker = (ticker ?? '').trim().toUpperCase();

  if (!place || !TICKER_FORMAT.test(normalizedTicker)) {
    return { mic, providerSymbol: null, status: 'to_verify' };
  }
  return {
    mic,
    providerSymbol: `${normalizedTicker}${place.providerSuffix}`,
    status: place.suffixVerified ? 'resolved' : 'to_verify',
  };
}
