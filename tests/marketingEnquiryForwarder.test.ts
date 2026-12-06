import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/api/leads/walkthrough';
const details = {fullName:'Cutover QA',phone:'0000000000',restaurantName:'TEST - DO NOT CONTACT',email:'qa@example.invalid'};
const make = (body:unknown=details,headers:Record<string,string>={}) => new Request('https://www.aatmyampos.in/api/leads/walkthrough',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://www.aatmyampos.in',...headers},body:JSON.stringify(body)});
afterEach(()=>vi.unstubAllGlobals());
describe('Cloudflare public enquiry forwarding',()=>{
 it('saves through the existing fixed Render endpoint without forwarding cookies or credentials',async()=>{
  const network=vi.fn().mockResolvedValue(new Response(JSON.stringify({success:true,lead:{id:'lead-confirmed',phone:'private'},isRescheduled:false}),{status:200}));vi.stubGlobal('fetch',network);
  const response=await onRequest({request:make({...details,tenantId:'forged'},{Cookie:'session=private',Authorization:'Bearer private'})});
  expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual({success:true,lead:{id:'lead-confirmed'},isRescheduled:false});
  const [url,options]=network.mock.calls[0];expect(url).toBe('https://aatmyam-marketing-preview.onrender.com/api/leads/walkthrough');expect(options.headers).toEqual({'Content-Type':'application/json'});expect(JSON.parse(options.body)).toEqual(details);expect(network).toHaveBeenCalledTimes(1);
 });
 it.each([['cross-origin',make(details,{Origin:'https://unrelated.invalid'}),403],['missing required fields',make({}),400],['oversized request',make({...details,notes:'x'.repeat(66000)}),413],['non-JSON',make(details,{'Content-Type':'text/plain'}),415],['read request',new Request('https://www.aatmyampos.in/api/leads/walkthrough'),405]])('rejects %s without contacting Render',async(_name,request,status)=>{
  const network=vi.fn();vi.stubGlobal('fetch',network);const response=await onRequest({request:request as Request});expect(response.status).toBe(status);expect(network).not.toHaveBeenCalled();
 });
 it.each([new Response('<html>error</html>',{status:502}),new Response(JSON.stringify({success:true}),{status:200}),new Response(JSON.stringify({success:true,lead:{id:'fake'}}),{status:500})])('never reports success for an unconfirmed upstream response',async upstream=>{
  const network=vi.fn().mockResolvedValue(upstream);vi.stubGlobal('fetch',network);const response=await onRequest({request:make()});expect(response.status).toBe(502);expect((await response.json()).success).toBe(false);expect(network).toHaveBeenCalledTimes(1);
 });
 it('does not automatically retry an uncertain submission',async()=>{const network=vi.fn().mockRejectedValue(new TypeError('network failure'));vi.stubGlobal('fetch',network);expect((await onRequest({request:make()})).status).toBe(502);expect(network).toHaveBeenCalledTimes(1);});
});
