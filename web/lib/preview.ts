export function previewDocument(
  code: string,
  data: Record<string, string>,
  channel: string,
  { shared = false }: { shared?: boolean } = {},
) {
  const seed = JSON.stringify({ data, channel }).replace(/</g, "\\u003c");
  const imageSources = shared ? "data: blob:" : "data: blob: https:";
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src ${imageSources}; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none';">`;
  const bridge = `<script>(function(){
    const seed=${seed};let data=Object.assign(Object.create(null),seed.data);
    const send=(type,value)=>parent.postMessage({channel:seed.channel,type,value},'*');
    const storage={getItem:key=>Object.prototype.hasOwnProperty.call(data,String(key))?data[String(key)]:null,
      setItem:(key,value)=>{const next={...data,[String(key)]:String(value)};if(JSON.stringify(next).length>100000)throw new Error('应用存储已满');data=next;send('storage',data)},
      removeItem:key=>{delete data[String(key)];send('storage',data)},clear:()=>{data=Object.create(null);send('storage',data)},
      key:index=>Object.keys(data)[index]??null,get length(){return Object.keys(data).length}};
    Object.defineProperty(window,'localStorage',{value:storage});
    addEventListener('error',e=>send('error',e.message||'网页脚本运行失败'));
    addEventListener('unhandledrejection',e=>send('error',String(e.reason?.message||e.reason||'异步操作失败')));
  })();</script>`;
  if (shared) {
    return `<!doctype html>${policy}${bridge}${code.replace(/^\s*<!doctype html>\s*/i, "")}`;
  }
  return code.replace(/<head[^>]*>/i, (match) => match + policy + bridge);
}
