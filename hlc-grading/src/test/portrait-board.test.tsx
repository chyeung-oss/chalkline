import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PortraitMark, boardPortrait } from "@/components/student-portrait";
import { topOverallPlaces } from "@/lib/scoring";

const storedAt = "2026-12-17T17:25:31.702Z";

describe("leaderboard portraits", () => {
  it("uses the newer stored cartoon and draws it at 64px beside the name", () => {
    const portraits = [{ studentNumber: "HLC1", image: "older-file", updatedAt: "2026-12-11T16:47:14.361Z" }];
    const mine = { image: "stored-cartoon", status: "ready" as const, updatedAt: storedAt };
    const own = boardPortrait({ portraits, studentNumber: "hlc1", isMe: true, mine });
    expect(own?.src).toBe("data:image/jpeg;base64,stored-cartoon");
    expect(own?.version).toBe(storedAt);
    const other = boardPortrait({ portraits, studentNumber: "HLC1", isMe: false, mine: undefined });
    expect(other?.src).toBe("data:image/jpeg;base64,older-file");
    expect(boardPortrait({ portraits, studentNumber: "HLC9", isMe: false, mine: undefined })).toBeNull();
    expect(boardPortrait({ portraits, studentNumber: "HLC1", isMe: true, mine: { image: null, status: "pending", updatedAt: storedAt } })).toEqual({ src: null, version: storedAt, pending: true });

    const rows = topOverallPlaces([
      { rank: 10, name: "Ada", isMe: true, studentNumber: "HLC1" },
      { rank: 11, name: "Bea", isMe: false, studentNumber: "HLC2" },
    ]);
    const view = render(
      <ol>
        {rows.map((row) => {
          const picture = boardPortrait({ portraits, studentNumber: row.studentNumber, isMe: row.isMe, mine });
          return (
            <li key={row.name}>
              <PortraitMark {...(picture ?? { src: null })} />
              <span>{row.name}</span>
            </li>
          );
        })}
      </ol>,
    );
    expect(view.getByText("Ada")).toBeInTheDocument();
    expect(view.queryByText("Bea")).toBeNull();
    const img = view.container.querySelector("img");
    expect(img?.className).toContain("size-16");
    expect(img?.getAttribute("src")).toBe("data:image/jpeg;base64,stored-cartoon");
    expect(view.container.querySelectorAll("img")).toHaveLength(1);
  });

  it("shows a gray HLC default when a listed student has no icon, and does not draw a generated picture", () => {
    const view = render(<PortraitMark src={null} />);
    expect(screen.getByText("HLC")).toBeInTheDocument();
    expect(screen.getByText("No icon yet.")).toBeInTheDocument();
    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.querySelector(".default-icon")?.className).toContain("ring-neutral-400");
    expect(view.container.querySelector(".default-icon")?.className).toContain("size-16");
  });

  it("says Verification in process for a saved photo that is not an AI icon yet, and does not draw the camera photo", () => {
    const view = render(<PortraitMark src="data:image/jpeg;base64,Y2FtZXJh" pending />);
    expect(screen.getByText("Verification in process.")).toBeInTheDocument();
    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.queryByText("No icon yet.")).toBeNull();
    expect(screen.queryByText("HLC")).toBeNull();
  });
});
