import { type Origin, validOrigin } from "./item";
import { InvalidInputError, requiredText } from "./validation";

// Os limites mantêm a retomada curta: ela vai inteira para a conversa da IA.
const MAX_PENDING = 20;

export type ContextInput = {
  readonly goal: string;
  readonly pending: readonly string[];
  readonly nextStep: string;
  /** O que não cabe no resumo da retomada, mas vale guardar. */
  readonly details?: string | undefined;
};

/** Retrato de uma parada. Não é editado: a próxima parada gera outro. */
export type Context = Origin & {
  readonly goal: string;
  readonly pending: readonly string[];
  readonly nextStep: string;
  readonly details: string | null;
};

export function createContext(input: ContextInput, origin: Origin): Context {
  if (input.pending.length > MAX_PENDING) {
    throw new InvalidInputError(
      `Um contexto aceita até ${MAX_PENDING} pendências e recebeu ${input.pending.length}. Junte as que forem parecidas.`,
    );
  }
  return {
    ...validOrigin(origin),
    goal: requiredText(input.goal, "objetivo", 500),
    pending: input.pending.map((item, index) => requiredText(item, `pendência ${index + 1}`, 300)),
    nextStep: requiredText(input.nextStep, "próximo passo", 500),
    details: input.details?.trim() ? requiredText(input.details, "detalhes", 20_000) : null,
  };
}
