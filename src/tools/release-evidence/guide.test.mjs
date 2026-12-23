import test from "node:test";
import assert from "node:assert/strict";
import { guide } from "./guide.mjs";

const owner = {settings:{initialDevelopment:"minor-for-features-and-breaking"}};
test("a commit is not a release and evidence-only changes need not bump a package",()=>{
  assert.equal(guide({stage:"work-in-progress",impact:"breaking",previousVersion:"1.2.3"}).suggestion,"no-release-now");
  assert.equal(guide({stage:"complete",impact:"evidence-only",previousVersion:"0.9.0"},owner).suggestion,"no-bump-needed");
  assert.equal(guide({}).suggestion,"determine-scope");
});
test("SemVer 1.x and the owner's explicit 0.x convention are distinguished",()=>{
  for (const [impact,expected] of [["compatible-fix","1.2.4"],["new-capability","1.3.0"],["breaking","2.0.0"]])
    assert.equal(guide({previousVersion:"1.2.3",stage:"complete",impact}).candidateVersion,expected);
  for(const [impact,ver] of [["breaking","0.10.0"],["new-capability","0.10.0"],["compatible-fix","0.9.1"]])
    assert.equal(guide({previousVersion:"0.9.0",stage:"complete",impact},owner).candidateVersion,ver);
  assert.equal(guide({previousVersion:"0.9.0",stage:"complete",impact:"breaking"}).suggestion,"choose-initial-development-convention");
  assert.equal(guide({previousVersion:"1.0.0-beta.1",stage:"complete",impact:"compatible-fix"}).suggestion,"determine-prerelease-policy");
  for(const bad of ["v0.9.0","0.9"," 1.0.0","^0.8.0","1.0.0-01"])
    assert.throws(()=>guide({previousVersion:bad}),/INVALID_RELEASE_GUIDE_INPUT/);
});
