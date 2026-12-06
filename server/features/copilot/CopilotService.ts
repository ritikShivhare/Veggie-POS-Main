import { replyToPublicQuestion, websiteReplyAsText } from "../../../shared/publicWebsiteHelp";

/** Compatibility endpoint for older website clients. Public facts only; never reads account data. */
export class CopilotService {
  public async handleChat(
    prompt: string,
    history: unknown[],
    _tenantId: string,
    _tenantName: string,
    _staffName: string,
    _staffRole: string
  ): Promise<{ reply: string; isImportant: boolean; isSimulated: boolean }> {
    const safePrompt = typeof prompt === "string" ? prompt : "";
    const answer = replyToPublicQuestion(safePrompt, history);
    // Preserve the old response shape. This flag never creates or promises an admin ticket.
    const isImportant = /\b(license|billing|subscription|price|payment|bug|error|contact|security)\b/i.test(safePrompt);
    return { reply: websiteReplyAsText(answer), isImportant, isSimulated: true };
  }
}
