import {inspect} from 'node:util';
import {writeFileSync} from 'node:fs';
import {relative,resolve} from 'node:path';

// Full spec output is written independently by Node's second reporter.
export default async function* report(events){
  const output=new Map();let timerWarnings=0,completed=0;
  for await(const {type,data} of events){
    if(type==='test:stdout'||type==='test:stderr'){
      const file=data.file?resolve(data.file):'test process',message=data.message;
      output.set(file,((output.get(file)||'')+message).slice(-24000));
      if(/ExperimentalWarning: The MockTimers API/.test(message))timerWarnings++;
    }else if(type==='test:pass'){
      if(++completed%100===0)yield 'Checked '+completed+' tests…\n';
    }else if(type==='test:fail'){
      yield '\nFAIL: '+data.name+'\n'+[data.file,data.line,data.column].filter(value=>value!=null).join(':')+'\n';
      yield inspect(data.details?.error,{depth:8,colors:false})+'\n';
      const messages=output.get(data.file?resolve(data.file):'test process');
      if(messages)yield 'Output from this test file:\n'+messages+'\n';
    }else if(type==='test:summary'&&!data.file){
      const c=data.counts;
      yield '\n'+(data.success?'PASS':'FAIL')+': '+c.passed+' passed; '+c.failed+' failed; '+c.cancelled+' cancelled; '+c.skipped+' skipped ('+c.tests+' tests).\n';
      const log=process.env.BIRD_TEST_FULL_LOG;
      if(log){
        writeFileSync(log+'.summary.json',JSON.stringify({node:process.version,...data,diagnosticFiles:output.size,mockTimerWarnings:timerWarnings},null,2)+'\n');
        yield 'Full test output: '+relative(process.cwd(),log)+'\n';
      }
      if(timerWarnings)yield 'Node MockTimers development warnings: '+timerWarnings+' (retained in the full log).\n';
      if(output.size)yield 'Test diagnostics from '+output.size+' files are retained there, including fault-injection output.\n';
    }
  }
}
