// Use the same Node executable for every check, on Windows and Linux.
// API suites only run against an explicitly enabled, disposable loopback database.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const tsx=require.resolve('tsx/cli');
const ci=['tools/test-business-policy.ts','tools/test-restaurant.ts','tools/test-stock-desks.ts','tools/test-print.ts','tools/test-restock.ts','tools/test-shifts.ts','tools/test-localized-report-pdf.ts'];
const http=['tools/test-restaurant-http.ts','tools/test-growth-http.ts','tools/test-stock-desks-http.mjs','tools/test-workspace-switch.ts','tools/check-print-routes.ts','tools/test-purchase-intake-http.mjs','tools/test-shifts-http.ts'];
if(process.argv[2]==='http'){for(const key of ['SHOPIQ_PRINT_ORIGIN','SHOPIQ_SHIFT_ORIGIN'])process.env[key]??=process.env.SHOPIQ_TEST_URL;}
const set=process.argv[2]==='http'?http:['tools/test-revenue.mjs','tools/test-workspace-display.mjs','tools/test-legacy-roman-copy.mjs',...ci];
for(const file of set){
 const native=file.endsWith('.mjs'), args=native?['--experimental-strip-types',file]:[tsx,file];
 const result=spawnSync(process.execPath,args,{stdio:'inherit',cwd:fileURLToPath(new URL('../',import.meta.url)),env:process.env});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status??1);
}
