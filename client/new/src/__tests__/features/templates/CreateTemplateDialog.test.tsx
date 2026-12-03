// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { template } from "@/__tests__/support/fixtures";
import { renderInCommunity } from "@/__tests__/support/renderWithProviders";
import { CreateTemplateDialog } from "@/features/templates/CreateTemplateDialog";

function setup(action: "create" | "edit" | "duplicate" = "create") {
  const onClose = vi.fn();
  const afterSubmit = vi.fn();
  const saved = template({ id: "new-template", title: "Community circle" });
  return {
    onClose,
    afterSubmit,
    ...renderInCommunity(
      <CreateTemplateDialog
        action={action}
        template={action === "create" ? undefined : saved}
        onClose={onClose}
        afterSubmit={afterSubmit}
      />,
      {
        api: {
          templates: {
            create: async () => saved,
            update: async () => saved,
          },
          tags: {
            listForTemplates: async () => [],
            setForTemplate: async () => undefined,
          },
        },
      },
    ),
  };
}

describe("CreateTemplateDialog", () => {
  it("creates a template and submits its tags", async () => {
    const user = userEvent.setup();
    const { api, onClose, afterSubmit } = setup();
    await user.type(await screen.findByRole("textbox", { name: "Template name" }), "Community circle");
    await user.type(screen.getByRole("textbox", { name: "Description" }), "A reusable format");
    await user.type(screen.getByRole("textbox", { name: "Add tag" }), "civic");
    await user.click(screen.getByRole("button", { name: "Add" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.templates.create).toHaveBeenCalledWith("c1", {
      title: "Community circle",
      description: "A reusable format",
      image: undefined,
    });
    expect(api.tags.setForTemplate).toHaveBeenCalledWith("c1", "new-template", [
      { id: "", title: "civic" },
    ]);
    expect(afterSubmit).toHaveBeenCalled();
  });

  it("updates an existing template instead of creating it", async () => {
    const user = userEvent.setup();
    const { api } = setup("edit");
    await user.click(await screen.findByRole("button", { name: "Update" }));

    await waitFor(() => expect(api.templates.update).toHaveBeenCalled());
    expect(api.templates.create).not.toHaveBeenCalled();
  });
});
