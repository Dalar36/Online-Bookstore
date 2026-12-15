import {defineConfig} from 'vitest/config';
export default defineConfig({test:{
  environment:'node',
  include:['tests/integration/**/*.test.ts','tests/concurrency/**/*.test.ts','tests/regression/**/*.test.ts'],
  testTimeout:20000,
  // Purchase and concurrency files share one isolated D1 database and one JSONL
  // results file, so files must not run in parallel.
  fileParallelism:false
}});
