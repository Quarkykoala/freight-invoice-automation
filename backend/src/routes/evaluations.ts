import { Router, Request, Response, NextFunction } from 'express';
import { registerExample, runEvaluation } from '../services/evaluation/evalRunner';
import { dbStorage } from '../db/storageAdapter';
import { logAudit } from '../services/audit/auditLogger';
import { mockProvider } from '../services/ai/providers/mockProvider';

const router = Router();

// POST /api/evaluations/examples - Create evaluation example
router.post('/examples', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, inputText, expectedOutput, tags } = req.body;
    
    // Support either camelCase or snake_case
    const text = inputText || req.body.input_text;
    const expected = expectedOutput || req.body.expected_output;

    if (!name || !text || !expected) {
      return res.status(400).json({ success: false, error: 'Required fields missing' });
    }

    const example = await registerExample({
      name,
      input_text: text,
      expected_output: expected,
      tags: tags || []
    });

    await logAudit('example_registered', 'evaluation_example', example.id, { name });
    return res.status(201).json({ success: true, data: example });
  } catch (err) {
    next(err);
  }
});

// GET /api/evaluations/examples - List examples
router.get('/examples', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const list = await dbStorage.listExamples();
    return res.json({ success: true, data: list });
  } catch (err) {
    next(err);
  }
});

// POST /api/evaluations/run/:exampleId - Run evaluation against mock/provider output
router.post('/run/:exampleId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { modelOutput } = req.body;
    let output = modelOutput || req.body.model_output;

    const example = await dbStorage.getExample(String(req.params.exampleId));
    if (!example) {
      return res.status(404).json({ success: false, error: 'Example not found' });
    }

    if (!hasMeaningfulModelOutput(output)) {
      const mockResult = await mockProvider.extract({
        documentId: example.id,
        rawText: example.input_text,
        options: { scenario: 'complete_valid' }
      });
      output = mockResult.parsedOutput;
    }

    const evalResult = await runEvaluation(example, output);

    await logAudit('evaluation_executed', 'evaluation_run', example.id, {
      metrics: evalResult.metrics
    });

    return res.json({ success: true, data: evalResult });
  } catch (err) {
    next(err);
  }
});

function hasMeaningfulModelOutput(output: unknown): boolean {
  if (!output || typeof output !== 'object') return false;
  return Object.keys(output as Record<string, unknown>).length > 0;
}

// GET /api/evaluations/examples/:exampleId/runs - List runs for example
router.get('/examples/:exampleId/runs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const runs = await dbStorage.listEvaluationRuns(String(req.params.exampleId));
    return res.json({ success: true, data: runs });
  } catch (err) {
    next(err);
  }
});

// GET /api/evaluations/runs/:id - Get evaluation run
router.get('/runs/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const run = await dbStorage.getEvaluationRun(String(req.params.id));
    if (!run) {
      return res.status(404).json({ success: false, error: 'Evaluation run not found' });
    }
    return res.json({ success: true, data: run });
  } catch (err) {
    next(err);
  }
});

export default router;
