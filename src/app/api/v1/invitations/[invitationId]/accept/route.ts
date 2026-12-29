import { authenticateRequest } from "@/server/middleware/authenticate";
import { v, validateInput } from "@/server/middleware/validate-request";
import { acceptInvitation } from "@/server/modules/invitations/invitations.service";
import { BadRequestError } from "@/server/shared/errors/app-error";
import { apiSuccess, withErrorHandler } from "@/server/shared/errors/error-handler";

const acceptInvitationSchema = v.object({
  token: v.optional(v.string({ minLength: 1, maxLength: 256 })),
});

export const POST = withErrorHandler(
  async (
    request: Request,
    context: { params: Promise<{ invitationId: string }> },
  ) => {
    const { invitationId } = await context.params;
    const session = await authenticateRequest(request);

    const rawText = await request.text();
    let body: { token?: string } = {};
    if (rawText.trim() !== "") {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch (error) {
        throw new BadRequestError("Invalid JSON request body.", undefined, error);
      }
      body = validateInput(parsedJson, acceptInvitationSchema);
    }

    const result = await acceptInvitation(session.user, invitationId, body);
    return apiSuccess(result);
  },
);
