import test from 'node:test';
import assert from 'node:assert/strict';
import relay from '../scripts/twilio/inbound.cjs';
test('Twilio Protected Function forwards only expected account and message fields',async t=>{
  const ctx={ACCOUNT_SID:'ACtest',N8N_INBOUND_SECRET:'x'.repeat(40),N8N_INBOUND_URL:'https://automation.example.com/webhook/test'};
  const event={AccountSid:'ACtest',MessageSid:'SM'+'f'.repeat(32),Body:'hello +', request:{headers:{}}};
  const old=globalThis.Twilio;
  globalThis.Twilio={Response:class{setStatusCode(s){this.status=s} appendHeader(){} setBody(){}}};
  t.after(()=>{globalThis.Twilio=old});
  const send=(c,e)=>new Promise(resolve=>relay.handler(c,e,(_,r)=>resolve(r.status)));
  const mock=t.mock.method(globalThis,'fetch',async (_,opts)=>{
    assert.equal(opts.headers['X-SiteDesk-Ingress'],ctx.N8N_INBOUND_SECRET);
    assert.equal(opts.body.has('request'),false);
    assert.equal(opts.redirect,'error');
    return {ok:true};
  });
  assert.equal(await send({},event),503);
  assert.equal(await send(ctx,{...event,AccountSid:'other'}),403);
  assert.equal(await send(ctx,{...event,MessageSid:''}),403);
  assert.equal(mock.mock.callCount(),0);
  assert.equal(await send(ctx,event),200);
  assert.equal(await send(ctx,{...event,MessageStatus:'delivered'}),200);
  mock.mock.mockImplementation(async()=>{throw Error()});
  assert.equal(await send(ctx,event),502);
});
