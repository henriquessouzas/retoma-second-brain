import { requiredText } from "./validation";

/** De onde e quando veio uma gravação. Identificador e data vêm de fora do domínio. */
export type Origin = {
  readonly id: string;
  readonly project: string;
  readonly source: string;
  readonly createdAt: Date;
};

export function validOrigin({ id, project, source, createdAt }: Origin): Origin {
  return { id, project, source: requiredText(source, "origem", 60), createdAt };
}
