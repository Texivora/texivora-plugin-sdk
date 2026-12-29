type Path = readonly PropertyKey[];

/** Leaves `contributes` from any depth. The plugin's schema reports it. */
export class RefusedContribution extends Error {
  readonly path: Path;

  constructor(path: Path, options?: ErrorOptions) {
    super('Refused contribution', options);
    this.path = path;
  }
}

export function refuse(...path: Path): never {
  throw new RefusedContribution(path);
}
