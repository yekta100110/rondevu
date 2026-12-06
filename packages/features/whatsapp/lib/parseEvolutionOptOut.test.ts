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

  it("supports @lid JIDs via senderPn and remoteJidAlt", () => {
    const viaSenderPn = parseEvolutionOptOut({
      event: "messages.upsert",
      data: {
        key: {
          remoteJid: "123456789012345@lid",
          senderPn: "905521191987@s.whatsapp.net",
          fromMe: false,
        },
        message: { conversation: "DUR" },
      },
    });
    expect(viaSenderPn).toEqual({
      shouldOptOut: true,
      phoneNumber: "+905521191987",
      command: "DUR",
    });

    const viaRemoteJidAlt = parseEvolutionOptOut({
      event: "MESSAGES_UPSERT",
      data: {
        key: {
          remoteJid: "123456789012345@lid",
          remoteJidAlt: "905551112233:12@s.whatsapp.net",
          fromMe: false,
        },
        message: { extendedTextMessage: { text: "İPTAL" } },
      },
    });
    expect(viaRemoteJidAlt).toEqual({
      shouldOptOut: true,
      phoneNumber: "+905551112233",
      command: "İPTAL",
    });

    // @lid without any fallback phone number must be ignored
    const lidWithoutPhone = parseEvolutionOptOut({
      event: "messages.upsert",
      data: {
        key: {
          remoteJid: "123456789012345@lid",
          fromMe: false,
        },
        message: { conversation: "STOP" },
      },
    });
    expect(lidWithoutPhone.shouldOptOut).toBe(false);
  });

  it("supports array data and data.messages payload shapes", () => {
    const arrayData = parseEvolutionOptOut({
      event: "messages.upsert",
      data: [
        {
          key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: false },
          message: { conversation: "Merhaba" },
        },
        {
          key: { remoteJid: "905551112233@s.whatsapp.net", fromMe: false },
          message: { conversation: "STOP" },
        },
      ],
    });
    expect(arrayData).toEqual({
      shouldOptOut: true,
      phoneNumber: "+905551112233",
      command: "STOP",
    });

    const nestedMessages = parseEvolutionOptOut({
      event: "MESSAGES_UPSERT",
      data: {
        messages: [
          {
            key: {
              remoteJid: "99999@lid",
              senderPn: "905521191987@s.whatsapp.net",
              fromMe: false,
            },
            message: { conversation: "dur" },
          },
        ],
      },
    });
    expect(nestedMessages).toEqual({
      shouldOptOut: true,
      phoneNumber: "+905521191987",
      command: "DUR",
    });
  });
});
