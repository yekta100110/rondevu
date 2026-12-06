import { describe, expect, it } from "vitest";
import { parseEvolutionOptOut } from "./parseEvolutionOptOut";

describe("parseEvolutionOptOut", () => {
  it("recognizes DUR, STOP, İPTAL, and iptal from individual WhatsApp chats", () => {
    for (const text of ["DUR", "dur", "  stop ", "İPTAL", "iptal"]) {
      const result = parseEvolutionOptOut({
        event: "messages.upsert",
        data: {
          key: {
            remoteJid: "905521191987@s.whatsapp.net",
            fromMe: false,
          },
          message: {
            conversation: text,
          },
        },
      });

      expect(result.shouldOptOut).toBe(true);
      expect(result.phoneNumber).toBe("+905521191987");
    }
  });

  it("extracts text from extendedTextMessage and ephemeralMessage", () => {
    const extended = parseEvolutionOptOut({
      event: "MESSAGES_UPSERT",
      data: {
        key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: false },
        message: { extendedTextMessage: { text: "dur" } },
      },
    });
    expect(extended.shouldOptOut).toBe(true);
    expect(extended.phoneNumber).toBe("+905521191987");

    const ephemeral = parseEvolutionOptOut({
      event: "messages.upsert",
      data: {
        key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: false },
        message: { ephemeralMessage: { message: { conversation: "STOP" } } },
      },
    });
    expect(ephemeral.shouldOptOut).toBe(true);
  });

  it("ignores self-sent messages, group chats, non-matching text, and other events", () => {
    expect(
      parseEvolutionOptOut({
        event: "messages.upsert",
        data: {
          key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: true },
          message: { conversation: "DUR" },
        },
      }).shouldOptOut
    ).toBe(false);

    expect(
      parseEvolutionOptOut({
        event: "messages.upsert",
        data: {
          key: { remoteJid: "120363012345678901@g.us", fromMe: false },
          message: { conversation: "DUR" },
        },
      }).shouldOptOut
    ).toBe(false);

    expect(
      parseEvolutionOptOut({
        event: "messages.upsert",
        data: {
          key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: false },
          message: { conversation: "Merhaba, randevumu teyit ediyorum" },
        },
      }).shouldOptOut
    ).toBe(false);

    expect(
      parseEvolutionOptOut({
        event: "connection.update",
        data: { state: "open" },
      }).shouldOptOut
    ).toBe(false);
  });
});
