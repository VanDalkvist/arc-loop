import {test} from 'node:test';
import assert from 'node:assert/strict';
import {review} from './entry.mjs';

test('adverse facts and missing returns remain visible before judgement',()=>{
  const fact={id:'a',outcome:'FAIL',observed:'100 USD',evidence:'receipt'};
  const snapshot={idealState:'100 EUR',criteria:[{id:'ISC-1',criterion:'EUR'}],position:{verdict:'reached'},
    loops:[{question:'Visible?',turns:[{checks:[{id:'a'},{id:'b'}],runs:[
      {state:'VERIFIED',status:'FAILED',observations:[fact]}, {state:'AWAITING_RETURN',observations:null}]}]}]};
  const result=review({arc:'arc-000001'},{settings:{reviewerPolicy:'fresh reader'},readArc:()=>snapshot});
  assert.deepEqual(result.attempts[0].rows[0].fact,fact);
  assert.equal(result.attempts[1].coverage.reported,0);
  assert.equal(result.attempts[0].rows[1].fact,null);
  assert.equal(result.reviewerPolicy,'fresh reader');
  assert.equal('position' in result,false);
  assert.throws(()=>review({arc:'arc-000001'},{settings:{}}),/REQUIRES_ARC_READER/);
});
