// Read-only PYQ viewer API (local dev Mongo only).
//   GET /api/pyq?list=1          -> papers of this exam with question / solution counts
//   GET /api/pyq?paper=<paper id> -> { paper, questions (by q_no), paragraphs }
import { NextResponse } from "next/server";
import { getDb } from "@/server/mongo";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const db = await getDb();
  const paperId = sp.get("paper");
  if (paperId) {
    const paper = await db.collection("pyq_papers").findOne({ id: paperId }, { projection: { _id: 0 } });
    if (!paper) return NextResponse.json({ error: "paper not found" }, { status: 404 });
    const questions = await db.collection("pyq_questions").find({ paper_id: paperId }, { projection: { _id: 0 } }).toArray();
    questions.sort((a, b) => (parseInt(a.q_no, 10) || 0) - (parseInt(b.q_no, 10) || 0));
    const paragraphs = await db.collection("pyq_paragraphs").find({ paper_id: paperId }, { projection: { _id: 0 } }).toArray();
    return NextResponse.json({ paper, questions, paragraphs });
  }
  const papers = await db.collection("pyq_papers").find({}, { projection: { _id: 0, id: 1, slug: 1, title: 1, exam_name: 1, year: 1, exam_date: 1, shift: 1, status: 1, total_questions: 1, has_known_issues: 1 } }).toArray();
  const stats = await db.collection("pyq_questions").aggregate([
    { $group: {
        _id: "$paper_id",
        questions: { $sum: 1 },
        solved: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: [{ $arrayElemAt: [{ $ifNull: ["$solutions", []] }, 0] }, ""] } }, 0] }, 1, 0] } },
        disputes: { $sum: { $cond: [{ $eq: ["$extra.solution_meta.dispute.resolved", false] }, 1, 0] } },
        noKey: { $sum: { $cond: [{ $eq: ["$extra.solution_meta.no_key", true] }, 1, 0] } },
    } },
  ]).toArray();
  const byId = new Map(stats.map((s) => [s._id, s]));
  const rows: any[] = papers.map((p) => {
    const s = byId.get(p.id) || { questions: 0, solved: 0, disputes: 0, noKey: 0 };
    return { ...p, questions: s.questions, solved: s.solved, disputes: s.disputes, noKey: s.noKey };
  });
  rows.sort((a, b) => String(b.exam_date || b.year || "").localeCompare(String(a.exam_date || a.year || "")));
  return NextResponse.json({ exam: db.databaseName, papers: rows });
}
