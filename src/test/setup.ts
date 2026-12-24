import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/dom";

// The first use of a page imports its code; the default of one second is too short on a busy PC or in CI.
configure({ asyncUtilTimeout: 10_000 });
