/** The asset does not exist. */
export class AssetNotFoundError extends Error {
  override readonly name = 'AssetNotFoundError';

  constructor(readonly assetId: string) {
    super(`Asset not found: ${assetId}`);
  }
}

/**
 * The asset has no trusted provider symbol yet (`to_verify`, CAP-35): no
 * request is spent on a symbol that may be wrong.
 */
export class UnresolvedProviderSymbolError extends Error {
  override readonly name = 'UnresolvedProviderSymbolError';

  constructor(readonly assetId: string) {
    super(`Asset ${assetId} has no resolved provider symbol`);
  }
}

/** A correction must target an existing raw close. */
export class NoRawCloseError extends Error {
  override readonly name = 'NoRawCloseError';

  constructor(
    readonly assetId: string,
    readonly date: string,
  ) {
    super(`No raw close for asset ${assetId} on ${date}: nothing to correct`);
  }
}
