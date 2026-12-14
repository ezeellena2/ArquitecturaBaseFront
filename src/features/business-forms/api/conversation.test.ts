import { describe, expect, it } from "vitest";
import accepted from "@/test/fixtures/forms-conversation-http/accepted.json";
import createdTooLarge from "@/test/fixtures/forms-conversation-http/created-too-large.json";
import created from "@/test/fixtures/forms-conversation-http/created.json";
import detail from "@/test/fixtures/forms-conversation-http/detail-es.json";
import options from "@/test/fixtures/forms-conversation-http/suggestion-options-es.json";
import status from "@/test/fixtures/forms-conversation-http/status-es.json";
import { readSuggestionOptions } from "./suggestions";
import { readFormCommit, readFormDetail, readFormPublicationReceipt, readFormPublicationStatus } from "./response";

// CC1-A (AB-338): the HTTP bodies FormConversationPublicationTests captures for a form completed by chatting; the backend's
// exporter keeps them (cohort «conversation» of export-responses-http.ps1).
describe("forms completed by chatting", () => {
  it("reads the channel modes of the draft and of the active version", () => {
    expect(readFormCommit(created).definition.draft.channelModes).toEqual(["conversation"]);
    const loaded = readFormDetail(detail);
    expect(loaded.publication.activeVersion?.channelModes).toEqual(["conversation"]);
    expect(loaded.capabilities.canPreview).toBe(false);
  });
  it("reads a suggestion to a form that is only completed by chatting as unavailable", () => {
    expect(readSuggestionOptions(options).unavailableDestinations.map(item => item.state)).toEqual(["ConversationOnly"]);
  });
  it("reads a publication that is already published and the question that does not fit", () => {
    expect(readFormPublicationReceipt(accepted, accepted.definitionId, accepted.requestId, accepted.draftRevision).state).toBe("Published");
    expect(readFormPublicationStatus(status, status.definitionId, status.requestId).cultures.length).toBeGreaterThan(0);
    expect(readFormCommit(createdTooLarge).definition.conversationProblems).toEqual([
      expect.objectContaining({ code: "Forms.Conversation.ReadingTooLarge" })]);
  });
});
