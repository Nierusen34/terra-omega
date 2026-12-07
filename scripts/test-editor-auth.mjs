import assert from "node:assert/strict";
import crypto from "node:crypto";
import {createEditorToken,verifyEditorToken,requireEditor} from "../api/_lib/auth.js";
// Isolated secret only: never reads production secrets or writes data.
process.env.EDITOR_AUTH_SECRET="test-only-not-a-production-secret";
const token=createEditorToken();
assert.equal(verifyEditorToken(token),true);
assert.equal(verifyEditorToken(token+".extra"),false);
assert.equal(verifyEditorToken(token.slice(0,-1)+"!"),false);
assert.equal(verifyEditorToken("x".repeat(4096)),false);
function signed(payload){
 const encoded=Buffer.from(JSON.stringify(payload)).toString("base64url");
 return encoded+"."+crypto.createHmac("sha256",process.env.EDITOR_AUTH_SECRET).update(encoded).digest("base64url");
}
const now=Math.floor(Date.now()/1000);
assert.equal(verifyEditorToken(signed({sub:"terra-omega-editor",exp:now-1})),false);
assert.equal(verifyEditorToken(signed({sub:"terra-omega-editor",exp:String(now+60)})),false);
assert.equal(verifyEditorToken(signed({sub:"other",exp:now+60})),false);
assert.equal(verifyEditorToken(signed({sub:"terra-z-editor",exp:now+60})),true);
for(const [header,expected] of [["",false],["Bearer "+token,true],["Bearer "+token+".extra",false]]){
 const headers={};let code=0;
 const response={setHeader:(k,v)=>{headers[k]=v;},status:n=>{code=n;return response;},json:()=>response};
 assert.equal(requireEditor({headers:{authorization:header}},response),expected);
 assert.match(headers["Cache-Control"],/no-store/);
 if(!expected)assert.equal(code,401);
}
delete process.env.EDITOR_AUTH_SECRET;
assert.equal(verifyEditorToken(token),false);
console.log("Autenticação: assinatura, validade, formato, cache e falha fechada aprovados.");
