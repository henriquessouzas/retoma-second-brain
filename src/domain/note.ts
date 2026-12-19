import { type Origin, validOrigin } from "./item";
import { requiredText } from "./validation";

export type NoteInput = {
  readonly title: string;
  readonly content: string;
};

export type Note = Origin & NoteInput;

export function createNote(input: NoteInput, origin: Origin): Note {
  return {
    ...validOrigin(origin),
    title: requiredText(input.title, "título", 150),
    content: requiredText(input.content, "conteúdo", 20_000),
  };
}
