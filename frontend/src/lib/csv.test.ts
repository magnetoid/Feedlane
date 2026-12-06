import { describe, expect, it } from "vitest";
import { fileSlug, toCsv } from "./csv";

describe("CSV", () => {
  it("quotes values with commas, quotes or line breaks", () => {
    expect(toCsv([["Jane Eyre, hardback", 'The "Annotated" Edition', "two\nlines", 12]])).toBe(
      '"Jane Eyre, hardback","The ""Annotated"" Edition","two\nlines",12',
    );
  });

  it("keeps a spreadsheet from running text from the shop as a formula", () => {
    expect(toCsv([["=HYPERLINK(\"x\")", "+1", "-sale", "@me", "plain"]])).toBe(`"'=HYPERLINK(""x"")",'+1,'-sale,'@me,plain`);
  });

  it("leaves numbers as they are, negative ones included", () => {
    expect(toCsv([[-3, 0, 1.5]])).toBe("-3,0,1.5");
  });

  it("writes empty cells for missing values and joins rows with CRLF", () => {
    expect(toCsv([["a", undefined, null], ["b"]])).toBe("a,,\r\nb");
  });

  it("makes file names from words", () => {
    expect(fileSlug("Irving Books on Google US", "issues")).toBe("irving-books-on-google-us-issues");
  });
});
