
import PDFDocument from 'pdfkit';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =================================
// GROQ API HELPER
// =================================

async function callGroq(
  messages,
  maxTokens = 3000,
  responseFormat = { type: 'json_object' }
) {
  if (!process.env.GROK_API_KEY) {
    throw new Error('GROK_API_KEY is missing in backend/.env');
  }

  const response = await fetch(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROK_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: process.env.GROK_MODEL || 'openai/gpt-oss-20b',
        messages,
        max_completion_tokens: maxTokens,
        response_format: responseFormat
      })
    }
  );

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error('Groq returned an invalid API response.');
  }

  if (!response.ok) {
    console.error('Groq API error:', data);

    throw new Error(
      data.error?.message ||
      `Groq API request failed with status ${response.status}`
    );
  }

  const choice = data.choices?.[0];

  if (!choice) {
    throw new Error('Groq did not return an AI response.');
  }

  if (choice.finish_reason === 'length') {
    console.error('Groq response stopped because of token limit.');

    throw new Error(
      'Groq response was incomplete because it reached the token limit. Please try again.'
    );
  }

  const content = choice.message?.content;

  if (!content || typeof content !== 'string' || !content.trim()) {
    console.error('Empty Groq response:', {
      finishReason: choice.finish_reason,
      usage: data.usage
    });

    throw new Error('Groq returned an empty response. Please try again.');
  }

  return content.trim();
}

// =================================
// JSON PARSER
// =================================

function parseAIJson(content) {
  if (!content || typeof content !== 'string') {
    throw new Error('Groq returned an empty JSON response.');
  }

  let cleaned = content.trim();

  cleaned = cleaned
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');

    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // Continue to the diagnostic error.
      }
    }

    console.error('Invalid Groq JSON response:', cleaned);

    throw new Error(
      'Groq returned invalid JSON. Please submit your answer again.'
    );
  }
}

// =================================
// QUESTION GENERATION
// =================================

export async function buildInterviewQuestions({
  role = 'Software Engineer',
  difficulty = 'medium',
  type = 'technical',
  count = 5
}) {
  const questionCount = Number(count);

  if (
    !Number.isInteger(questionCount) ||
    questionCount < 1 ||
    questionCount > 20
  ) {
    throw new Error('Question count must be between 1 and 20.');
  }

  if (!role || !String(role).trim()) {
    throw new Error('Please provide an interview role.');
  }

  const difficultyInstructions = {
    easy: 'Beginner-friendly questions testing fundamental knowledge.',
    medium: 'Intermediate questions testing practical application and problem-solving.',
    hard: 'Advanced questions testing deep knowledge, architecture, optimization, and complex problem-solving.'
  };

  const prompt = `
You are an experienced professional interviewer.

Generate EXACTLY ${questionCount} different interview questions.

Candidate role: ${role}
Interview difficulty: ${difficulty}
Interview type: ${type}

Difficulty instructions:
${difficultyInstructions[difficulty] || difficultyInstructions.medium}

Rules:
1. Generate exactly ${questionCount} questions.
2. Every question must be relevant to the selected role.
3. Follow the selected interview type.
4. Avoid repeating similar questions.
5. Questions should gradually test different skills.
6. Questions must be clear and realistic.
7. Do not provide answers.
8. Do not include introductions or explanations.
9. Return a JSON object with a "questions" array.
10. The array must contain exactly ${questionCount} strings.
`;

  try {
    const content = await callGroq(
      [
        {
          role: 'system',
          content:
            'You are a professional interviewer. Generate the requested questions. Return only a valid JSON object containing a questions array.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      Math.min(6000, Math.max(2000, questionCount * 300)),
      { type: 'json_object' }
    );

    const result = parseAIJson(content);

    if (
      !result ||
      !Array.isArray(result.questions) ||
      result.questions.length !== questionCount
    ) {
      throw new Error(
        `Groq did not generate exactly ${questionCount} questions. Please try again.`
      );
    }

    const questions = result.questions.map((question) =>
      String(question).trim()
    );

    if (questions.some((question) => !question)) {
      throw new Error('Groq generated an empty question.');
    }

    console.log(
      `Groq successfully generated ${questions.length} interview questions.`
    );

    return questions;
  } catch (error) {
    console.error('Groq question generation failed:', error.message);
    throw error;
  }
}

// =================================
// BACKWARD-COMPATIBLE SINGLE QUESTION
// =================================

export async function buildInterviewQuestion(
  role = 'Software Engineer',
  difficulty = 'medium',
  type = 'technical'
) {
  const questions = await buildInterviewQuestions({
    role,
    difficulty,
    type,
    count: 1
  });

  return questions[0];
}

// =================================
// ANSWER EVALUATION JSON SCHEMA
// =================================

const evaluationSchema = {
  type: 'object',
  properties: {
    technicalAccuracyScore: {
      type: 'number'
    },
    communicationScore: {
      type: 'number'
    },
    problemSolvingScore: {
      type: 'number'
    },
    relevanceScore: {
      type: 'number'
    },
    confidenceScore: {
      type: 'number'
    },
    overallScore: {
      type: 'number'
    },
    strengths: {
      type: 'array',
      items: {
        type: 'string'
      }
    },
    improvements: {
      type: 'array',
      items: {
        type: 'string'
      }
    },
    detailedFeedback: {
      type: 'string'
    },
    improvedAnswer: {
      type: 'string'
    },
    summary: {
      type: 'string'
    },
    feedback: {
      type: 'array',
      items: {
        type: 'string'
      }
    }
  },
  required: [
    'technicalAccuracyScore',
    'communicationScore',
    'problemSolvingScore',
    'relevanceScore',
    'confidenceScore',
    'overallScore',
    'strengths',
    'improvements',
    'detailedFeedback',
    'improvedAnswer',
    'summary',
    'feedback'
  ],
  additionalProperties: false
};

// =================================
// GROQ AI ANSWER EVALUATION
// =================================

export async function evaluateAnswer({
  question,
  answer,
  role = 'Software Engineer',
  difficulty = 'medium',
  type = 'technical'
}) {
  if (!question || !answer || !String(answer).trim()) {
    throw new Error(
      'Interview question and candidate answer are required.'
    );
  }

  const prompt = `
You are an experienced professional interviewer and evaluator.

Evaluate the candidate's answer based on the actual interview question.

Candidate role: ${role}
Difficulty: ${difficulty}
Interview type: ${type}

Interview question:
${question}

Candidate answer:
${answer}

Evaluate these five areas:

1. Technical accuracy: correctness and depth of knowledge.
2. Communication: clarity, organization, and explanation.
3. Problem solving: logical thinking and approach.
4. Relevance: how directly the answer addresses the question.
5. Confidence: how clearly and decisively the candidate explains their approach.

Important evaluation rules:

- Evaluate the actual content, not just keywords.
- Do not give high scores to incorrect or irrelevant answers.
- Do not assume confidence from writing style alone.
- Be fair to beginner-level candidates.
- Scores must be numbers between 0 and 100.
- Feedback must be specific and useful.
- Do not invent experience or achievements.
- Overall score should reflect the actual quality of the answer.
- If the answer is weak or irrelevant, give an appropriately low score.
- Strengths should describe what the candidate did well.
- Improvements should explain what the candidate needs to improve.
- The improvedAnswer should be a realistic example of a better answer.
- Keep feedback concise but useful.
- Return all required evaluation fields.
`;

  const scoreFields = [
    'technicalAccuracyScore',
    'communicationScore',
    'problemSolvingScore',
    'relevanceScore',
    'confidenceScore',
    'overallScore'
  ];

  try {
    const content = await callGroq(
      [
        {
          role: 'system',
          content:
            'You are an expert interview evaluator. Evaluate the candidate fairly and return all fields in the required JSON structure.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      3500,
      {
        type: 'json_schema',
        json_schema: {
          name: 'interview_answer_evaluation',
          strict: true,
          schema: evaluationSchema
        }
      }
    );

    const evaluation = parseAIJson(content);

    if (
      !evaluation ||
      typeof evaluation !== 'object' ||
      Array.isArray(evaluation)
    ) {
      throw new Error('Groq returned an invalid evaluation object.');
    }

    // Validate and normalize scores.

    for (const field of scoreFields) {
      if (
        typeof evaluation[field] !== 'number' ||
        !Number.isFinite(evaluation[field])
      ) {
        throw new Error(`Invalid AI evaluation score: ${field}`);
      }

      evaluation[field] = Math.max(
        0,
        Math.min(100, Math.round(evaluation[field]))
      );
    }

    // Validate text and array fields.

    if (
      !Array.isArray(evaluation.strengths) ||
      !Array.isArray(evaluation.improvements) ||
      !Array.isArray(evaluation.feedback) ||
      typeof evaluation.detailedFeedback !== 'string' ||
      typeof evaluation.improvedAnswer !== 'string' ||
      typeof evaluation.summary !== 'string'
    ) {
      throw new Error('Groq returned an incomplete evaluation.');
    }

    // Remove invalid array entries.

    evaluation.strengths = evaluation.strengths
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim());

    evaluation.improvements = evaluation.improvements
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim());

    evaluation.feedback = evaluation.feedback
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim());

    console.log(
      'Groq successfully evaluated an interview answer.'
    );

    return evaluation;
  } catch (error) {
    console.error(
      'Groq answer evaluation failed:',
      error.message
    );

    throw error;
  }
}

// =================================
// FINAL SCORE CALCULATION HELPER
// =================================

export function calculateFinalScore(questions = []) {
  const evaluatedQuestions = questions.filter(
    (item) =>
      item.score &&
      typeof item.score.overallScore === 'number'
  );

  if (evaluatedQuestions.length === 0) {
    throw new Error('No evaluated answers are available.');
  }

  const scoreFields = [
    'technicalAccuracyScore',
    'communicationScore',
    'problemSolvingScore',
    'relevanceScore',
    'confidenceScore',
    'overallScore'
  ];

  const finalScore = {};

  for (const field of scoreFields) {
    const validScores = evaluatedQuestions
      .map((item) => item.score[field])
      .filter(
        (value) =>
          typeof value === 'number' &&
          Number.isFinite(value)
      );

    finalScore[field] = validScores.length
      ? Math.round(
          validScores.reduce((sum, value) => sum + value, 0) /
          validScores.length
        )
      : 0;
  }

  finalScore.strengths = evaluatedQuestions.flatMap(
    (item) => item.score.strengths || []
  );

  finalScore.improvements = evaluatedQuestions.flatMap(
    (item) => item.score.improvements || []
  );

  finalScore.feedback = evaluatedQuestions.flatMap(
    (item) => item.score.feedback || []
  );

  finalScore.detailedFeedback = evaluatedQuestions
    .map(
      (item, index) =>
        `Question ${index + 1}: ${item.score.detailedFeedback || ''}`
    )
    .join('\n\n');

  finalScore.improvedAnswer = evaluatedQuestions
    .map(
      (item, index) =>
        `Question ${index + 1}:\n${item.score.improvedAnswer || ''}`
    )
    .join('\n\n');

  finalScore.summary =
    `Final average score: ${finalScore.overallScore}/100. ` +
    `Evaluated ${evaluatedQuestions.length} question(s).`;

  return finalScore;
}

// =================================
// PDF REPORT GENERATION
// =================================

export function generatePdfReport({
  name,
  role,
  question,
  answer,
  questions = [],
  difficulty,
  type,
  score,
  feedback,
  strengths,
  improvements,
  detailedFeedback,
  improvedAnswer,
  summary
}) {
  return new Promise((resolve, reject) => {
    try {
      // Support both multiple-question and old single-question reports.

      const reportQuestions = questions.length
        ? questions
        : [
            {
              question,
              answer,
              score
            }
          ];

      const evaluatedQuestions = reportQuestions.filter(
        (item) => item.score
      );

      const finalScore =
        score ||
        calculateFinalScore(evaluatedQuestions);

      const finalStrengths =
        strengths ||
        finalScore.strengths ||
        [];

      const finalImprovements =
        improvements ||
        finalScore.improvements ||
        [];

      const finalSummary =
        summary ||
        finalScore.summary ||
        'Interview evaluation completed.';

      const finalDetailedFeedback =
        detailedFeedback ||
        finalScore.detailedFeedback ||
        '';

      const finalFeedback =
        feedback ||
        finalScore.feedback ||
        [];

      const doc = new PDFDocument({
        margin: 45,
        size: 'A4',
        bufferPages: true
      });

      const outputDir = path.join(__dirname, '..', 'reports');

      fs.mkdirSync(outputDir, { recursive: true });

      const fileName = `report-${Date.now()}.pdf`;
      const outputPath = path.join(outputDir, fileName);

      const stream = fs.createWriteStream(outputPath);

      doc.pipe(stream);

      stream.on('error', reject);

      // -----------------------------
      // PDF HELPER FUNCTIONS
      // -----------------------------

      function addSection(title) {
        doc.moveDown(1);

        doc.font('Helvetica-Bold')
          .fontSize(14)
          .fillColor('#17324D')
          .text(title);

        doc.moveDown(0.4);

        doc.strokeColor('#D8E0E8')
          .lineWidth(1)
          .moveTo(45, doc.y)
          .lineTo(550, doc.y)
          .stroke();

        doc.moveDown(0.5);
      }

      function addParagraph(content) {
        doc.font('Helvetica')
          .fontSize(10)
          .fillColor('#333333')
          .text(String(content || 'Not available.'), {
            width: 500,
            lineGap: 3
          });

        doc.moveDown(0.5);
      }

      function addBulletList(items) {
        if (!Array.isArray(items) || items.length === 0) {
          addParagraph('No information available.');
          return;
        }

        items.forEach((item) => {
          doc.font('Helvetica')
            .fontSize(10)
            .fillColor('#333333')
            .text(`- ${item}`, {
              width: 490,
              indent: 12,
              lineGap: 3
            });

          doc.moveDown(0.3);
        });
      }

      function addScore(label, value) {
        const numericScore = Math.max(
          0,
          Math.min(100, Number(value) || 0)
        );

        doc.font('Helvetica')
          .fontSize(10)
          .fillColor('#333333')
          .text(`${label}: ${numericScore}/100`);

        const barX = 45;
        const barY = doc.y + 3;
        const barWidth = 500;
        const barHeight = 7;

        doc.roundedRect(
          barX,
          barY,
          barWidth,
          barHeight,
          3
        ).fill('#E6ECF2');

        if (numericScore > 0) {
          doc.roundedRect(
            barX,
            barY,
            barWidth * numericScore / 100,
            barHeight,
            3
          ).fill('#2878B5');
        }

        doc.y = barY + barHeight + 9;
      }

      // -----------------------------
      // REPORT HEADER
      // -----------------------------

      doc.font('Helvetica-Bold')
        .fontSize(23)
        .fillColor('#17324D')
        .text('AI Interview Coach Report', {
          align: 'center'
        });

      doc.moveDown(0.3);

      doc.font('Helvetica')
        .fontSize(9)
        .fillColor('#777777')
        .text('AI-Powered Interview Performance Assessment', {
          align: 'center'
        });

      doc.moveDown(1.5);

      // -----------------------------
      // CANDIDATE INFORMATION
      // -----------------------------

      addSection('Candidate Information');

      addParagraph(`Candidate Name: ${name || 'Candidate'}`);
      addParagraph(`Interview Role: ${role || 'Not specified'}`);
      addParagraph(`Difficulty: ${difficulty || 'Not specified'}`);
      addParagraph(`Interview Type: ${type || 'Not specified'}`);
      addParagraph(`Total Questions: ${reportQuestions.length}`);
      addParagraph(`Evaluated Questions: ${evaluatedQuestions.length}`);
      addParagraph(`Report Generated: ${new Date().toLocaleString()}`);

      // -----------------------------
      // OVERALL PERFORMANCE
      // -----------------------------

      addSection('Overall Performance');

      const overallScore = Math.max(
        0,
        Math.min(100, Number(finalScore.overallScore) || 0)
      );

      doc.font('Helvetica-Bold')
        .fontSize(27)
        .fillColor('#2878B5')
        .text(`${overallScore}/100`, {
          align: 'center'
        });

      doc.font('Helvetica')
        .fontSize(10)
        .fillColor('#555555')
        .text('Final Average Interview Score', {
          align: 'center'
        });

      doc.moveDown();

      // -----------------------------
      // FINAL SCORE BREAKDOWN
      // -----------------------------

      addSection('Final Score Breakdown');

      addScore('Technical Accuracy', finalScore.technicalAccuracyScore);
      addScore('Communication', finalScore.communicationScore);
      addScore('Problem Solving', finalScore.problemSolvingScore);
      addScore('Relevance', finalScore.relevanceScore);
      addScore('Confidence', finalScore.confidenceScore);

      // -----------------------------
      // EVERY QUESTION AND EVALUATION
      // -----------------------------

      reportQuestions.forEach((item, index) => {
        addSection(`Question ${index + 1} of ${reportQuestions.length}`);

        addParagraph(`Question:\n${item.question}`);

        addParagraph(
          `Candidate Answer:\n${item.answer || 'Not answered.'}`
        );

        if (!item.score) {
          addParagraph('This question has not been evaluated.');
          return;
        }

        addParagraph(
          `Overall Question Score: ${item.score.overallScore ?? 0}/100`
        );

        addScore(
          'Technical Accuracy',
          item.score.technicalAccuracyScore
        );

        addScore(
          'Communication',
          item.score.communicationScore
        );

        addScore(
          'Problem Solving',
          item.score.problemSolvingScore
        );

        addScore(
          'Relevance',
          item.score.relevanceScore
        );

        addScore(
          'Confidence',
          item.score.confidenceScore
        );

        addParagraph(
          `Summary:\n${item.score.summary || 'Not available.'}`
        );

        addParagraph(
          `Detailed Feedback:\n${item.score.detailedFeedback || 'Not available.'}`
        );

        doc.font('Helvetica-Bold')
          .fontSize(11)
          .fillColor('#17324D')
          .text('Strengths');

        addBulletList(item.score.strengths || []);

        doc.font('Helvetica-Bold')
          .fontSize(11)
          .fillColor('#17324D')
          .text('Areas for Improvement');

        addBulletList(item.score.improvements || []);

        doc.font('Helvetica-Bold')
          .fontSize(11)
          .fillColor('#17324D')
          .text('Suggested Improved Answer');

        addParagraph(
          item.score.improvedAnswer || 'Not available.'
        );
      });

      // -----------------------------
      // FINAL AI SUMMARY
      // -----------------------------

      addSection('Final Interview Summary');

      addParagraph(finalSummary);

      // -----------------------------
      // OVERALL STRENGTHS
      // -----------------------------

      addSection('Overall Strengths');

      addBulletList(finalStrengths);

      // -----------------------------
      // OVERALL IMPROVEMENTS
      // -----------------------------

      addSection('Overall Areas for Improvement');

      addBulletList(finalImprovements);

      // -----------------------------
      // ADDITIONAL FEEDBACK
      // -----------------------------

      addSection('Additional Feedback');

      addBulletList(finalFeedback);

      // -----------------------------
      // FINAL DETAILED FEEDBACK
      // -----------------------------

      if (finalDetailedFeedback) {
        addSection('Complete Evaluation Feedback');
        addParagraph(finalDetailedFeedback);
      }

      // -----------------------------
      // FOOTERS
      // -----------------------------

      const pageRange = doc.bufferedPageRange();

      for (
        let page = pageRange.start;
        page < pageRange.start + pageRange.count;
        page++
      ) {
        doc.switchToPage(page);

        doc.font('Helvetica')
          .fontSize(8)
          .fillColor('#888888')
          .text(
            `AI Interview Coach | Page ${page + 1 - pageRange.start}`,
            45,
            800,
            {
              width: 500,
              align: 'center',
              lineBreak: false
            }
          );
      }

      doc.end();

      stream.on('finish', () => {
        resolve({
          fileName,
          outputPath
        });
      });

    } catch (error) {
      reject(error);
    }
  });
}
