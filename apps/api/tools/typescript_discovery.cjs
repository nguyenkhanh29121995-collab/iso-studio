'use strict';
let source='';process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>source+=chunk);process.stdin.on('end',()=>{
  const input=JSON.parse(source||'{}');const ts=require(input.typescriptPath);const output={};
  const textOf=node=>node&&node.getText?node.getText().replace(/^['"`]|['"`]$/g,''):'';
  const decorators=node=>{if(ts.canHaveDecorators&&ts.canHaveDecorators(node))return ts.getDecorators(node)||[];return node.decorators||[]};
  const decInfo=dec=>{const expr=dec.expression;if(ts.isCallExpression(expr))return{name:expr.expression.getText().split('.').pop(),args:expr.arguments};return{name:expr.getText().split('.').pop(),args:[]}};
  for(const file of input.files||[]){const sf=ts.createSourceFile(file.path,file.content||'',ts.ScriptTarget.Latest,true,file.path.endsWith('x')?ts.ScriptKind.TSX:file.path.endsWith('.js')?ts.ScriptKind.JS:ts.ScriptKind.TS);const routes=[];
    const visit=node=>{
      if(ts.isClassDeclaration(node)){let base='';for(const dec of decorators(node)){const d=decInfo(dec);if(d.name==='Controller'&&d.args[0])base=textOf(d.args[0])}
        for(const member of node.members||[]){if(!ts.isMethodDeclaration(member))continue;for(const dec of decorators(member)){const d=decInfo(dec);if(!['Get','Post','Put','Patch','Delete','Head','Options'].includes(d.name))continue;const route=d.args[0]?textOf(d.args[0]):'';const pos=sf.getLineAndCharacterOfPosition(member.getStart(sf));routes.push({method:d.name.toUpperCase(),path:('/'+[input.projectBase,base,route].join('/')).replace(/\/+/g,'/').replace(/:([A-Za-z_]\w*)/g,'{$1}'),line:pos.line+1,symbol:`${node.name?.text||'Controller'}.${member.name.getText()}`,framework:'NestJS',engine:'typescript-compiler-api',confidence:'exact'});}}
      }
      if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)){const method=node.expression.name.text.toLowerCase();const owner=node.expression.expression.getText();if(['app','router'].includes(owner)&&['get','post','put','patch','delete','head','options'].includes(method)&&node.arguments[0]){const pos=sf.getLineAndCharacterOfPosition(node.getStart(sf));routes.push({method:method.toUpperCase(),path:textOf(node.arguments[0]),line:pos.line+1,symbol:owner+'.'+method,framework:'Express',engine:'typescript-compiler-api',confidence:'exact'});}}
      ts.forEachChild(node,visit);
    };visit(sf);if(routes.length)output[file.path]=routes;
  }
  process.stdout.write(JSON.stringify(output));
});
