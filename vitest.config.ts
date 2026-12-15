import {defineConfig} from 'vitest/config';
export default defineConfig({test:{projects:[
  {test:{name:'unit',environment:'node',include:['tests/unit/**/*.test.ts']}},
  {test:{name:'ui',environment:'jsdom',include:['tests/ui/**/*.test.tsx'],setupFiles:['tests/ui/setup.ts']},esbuild:{jsx:'automatic'}}
]}});
