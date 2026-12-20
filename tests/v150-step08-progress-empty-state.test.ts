import assert from "node:assert/strict";
import test from "node:test";

import { hasVisibleSectionsForProgressTab } from "../app/views/progress-view";

test("FIX-09: Calendar tab with calendar section enabled is not treated as empty", () => {
  assert.equal(hasVisibleSectionsForProgressTab(["calendar"], "calendar"), true);
  assert.equal(hasVisibleSectionsForProgressTab(["activities"], "calendar"), true);
  assert.equal(hasVisibleSectionsForProgressTab(["monthly"], "weekly"), true);
  assert.equal(hasVisibleSectionsForProgressTab(["balance"], "strength"), true);
  assert.equal(hasVisibleSectionsForProgressTab(["benchmarks"], "strength"), true);
  assert.equal(hasVisibleSectionsForProgressTab(["waist"], "body"), true);
});

test("FIX-09: genuinely empty tab or empty section list returns false", () => {
  assert.equal(hasVisibleSectionsForProgressTab([], "calendar"), false);
  assert.equal(hasVisibleSectionsForProgressTab(["weekly", "coverage"], "calendar"), false);
  assert.equal(hasVisibleSectionsForProgressTab([], "all"), false);
});
