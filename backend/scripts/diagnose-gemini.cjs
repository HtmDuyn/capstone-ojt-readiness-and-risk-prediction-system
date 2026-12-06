// Run in the backend directory, locally or in Render Shell:
// node scripts/diagnose-gemini.cjs
// Uses a synthetic CV only; never reads student files or the database.
require('dotenv').config({ path: require('node:path').resolve(__dirname, '../.env'), quiet: true });

async function main() {
  const { generateGeminiJson, geminiConfig } = require('../dist/shared/gemini.js');
  const { extractCvWithGemini } = require('../dist/modules/student-portal/cv/gemini-cv.provider.js');
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const config = geminiConfig();
  let failed = false;
  const probe = async (name, work) => {
    try {
      await work();
      console.log(JSON.stringify({ probe: name, model: config.model, result: 'PASS' }));
    } catch (error) {
      failed = true;
      console.error(JSON.stringify({ probe: name, model: config.model, result: 'FAIL', code: error.errorCode || error.code, httpStatus: error.httpStatus }));
    }
  };
  await probe('text-json', () => generateGeminiJson('Return the requested JSON.', [{ text: 'Return {"ok":true}.' }], { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }, config));
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage().drawText('Professional CV\nSkills: JavaScript, SQL\nProject: Task Tracker - built a JavaScript task tracker.\nEducation: Bachelor of Information Technology', { x: 40, y: 700, size: 12, font, lineHeight: 20 });
  await probe('cv-pdf-schema', async () => {
    await extractCvWithGemini(Buffer.from(await pdf.save()), config);
  });
  if (failed) process.exitCode = 1;
}
main().catch(() => {
  console.error('Diagnostic could not start. Build the backend and check Gemini configuration.');
  process.exitCode = 1;
});
