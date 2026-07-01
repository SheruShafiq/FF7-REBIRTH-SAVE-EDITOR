import { cleanup, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import "../i18n"; // initialise the global i18next instance for useTranslation
import { UpdateToastContent } from "./DesktopUpdatePrompt";

afterEach(cleanup);

describe("DesktopUpdatePrompt update toast", () => {
  // notistack's Slide transition forks a ref onto whatever a snackbar renders and
  // throws "Custom snackbar is not refForwarding" if it never reaches a DOM node.
  // The update toast is passed via the `content` option, so it must forward its ref.
  it("UpdateToastContent forwards its ref to a DOM node", () => {
    const ref = createRef<HTMLDivElement>();

    render(<UpdateToastContent ref={ref} />);

    expect(ref.current).toBeInstanceOf(HTMLElement);
  });
});
