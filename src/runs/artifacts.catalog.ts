export type ArtifactName =
  | 'registration'
  | 'prompt'
  | 'expectedResults'
  | 'internalProjection'
  | 'submittedAnswers'
  | 'validation'
  | 'stdout'
  | 'stderr';

export const ARTIFACT_CATALOG: Record<ArtifactName, { file: string; kind: 'json' | 'text' }> =
  {
    registration: { file: 'registration.json', kind: 'json' },
    prompt: { file: 'prompt.json', kind: 'json' },
    expectedResults: { file: 'expectedResults.json', kind: 'json' },
    internalProjection: { file: 'internalProjection.json', kind: 'json' },
    submittedAnswers: { file: 'submittedAnswers.json', kind: 'json' },
    validation: { file: 'validation.json', kind: 'json' },
    stdout: { file: 'stdout.log', kind: 'text' },
    stderr: { file: 'stderr.log', kind: 'text' },
  };