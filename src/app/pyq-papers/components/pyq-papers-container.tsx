"use client";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Flex, Input, Pagination, Space, Spin, Switch, Table, Tag, Typography } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import MathExpression from "../../questions/components/question/math-expression";

const { Text, Title } = Typography;
const PAGE = 20;

type Row = any;

export default function PyqPapers() {
  const [exam, setExam] = useState("");
  const [papers, setPapers] = useState<Row[]>([]);
  const [filter, setFilter] = useState("");
  const [data, setData] = useState<{ paper: any; questions: any[]; paragraphs: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSol, setShowSol] = useState(true);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetch("/api/pyq?list=1").then((r) => r.json()).then((d) => {
      setExam(d.exam); setPapers(d.papers || []); setLoading(false);
    });
  }, []);

  const open = async (id: string) => {
    setLoading(true);
    const d = await (await fetch(`/api/pyq?paper=${encodeURIComponent(id)}`)).json();
    // images of a PYQ paper live in <images>/pyq/<slug>/ ; MathExpression reads this key
    localStorage.setItem("filespath", `pyq/${d.paper.slug}`);
    setData(d); setPage(1); setLoading(false);
  };

  const shown = useMemo(() => {
    if (!data) return [];
    return data.questions.filter((q) => !onlyFlagged || q.extra?.solution_meta?.dispute || q.extra?.solution_meta?.no_key || q.has_issue);
  }, [data, onlyFlagged]);

  if (loading) return <Spin style={{ margin: 40 }} />;

  if (!data) {
    const rows = papers.filter((p) => (p.title || "").toLowerCase().includes(filter.toLowerCase()));
    return (
      <div>
        <Title level={3}>PYQ papers — {exam}</Title>
        <Input.Search allowClear placeholder="Filter by title" style={{ maxWidth: 360, marginBottom: 12 }} onChange={(e) => setFilter(e.target.value)} />
        <Table
          size="small" rowKey="id" dataSource={rows} pagination={{ pageSize: 50 }}
          onRow={(r) => ({ onClick: () => open(r.id), style: { cursor: "pointer" } })}
          columns={[
            { title: "Paper", dataIndex: "title" },
            { title: "Date", dataIndex: "exam_date", width: 110 },
            { title: "Status", dataIndex: "status", width: 90 },
            { title: "Questions", dataIndex: "questions", width: 90 },
            { title: "With solution", width: 120, render: (_: any, r: Row) => <Tag color={r.solved === r.questions ? "green" : "orange"}>{r.solved}/{r.questions}</Tag> },
            { title: "Flags", width: 200, render: (_: any, r: Row) => (<>{r.disputes ? <Tag color="red">{r.disputes} key disputes</Tag> : null}{r.noKey ? <Tag color="gold">{r.noKey} no key</Tag> : null}</>) },
          ]}
        />
      </div>
    );
  }

  const { paper, paragraphs } = data;
  const paras = new Map(paragraphs.map((p) => [p.id, p]));
  const slice = shown.slice((page - 1) * PAGE, page * PAGE);
  return (
    <div>
      <Flex gap={12} align="center" wrap="wrap" style={{ marginBottom: 12 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => setData(null)}>All papers</Button>
        <Title level={4} style={{ margin: 0 }}>{paper.title}</Title>
        <Tag>{paper.status}</Tag>
        <Space>Solutions <Switch checked={showSol} onChange={setShowSol} /></Space>
        <Space>Only flagged <Switch checked={onlyFlagged} onChange={(v) => { setOnlyFlagged(v); setPage(1); }} /></Space>
        <Text type="secondary">{shown.length} questions</Text>
      </Flex>
      {slice.map((q) => {
        const meta = q.extra?.solution_meta;
        const sol: string = q.solutions?.[0] || "";
        const opts = Object.keys(q.options || {}).filter((k) => String(q.options[k] ?? "").trim());
        return (
          <Card key={q.id} style={{ marginBottom: 12 }} size="small"
            title={`Q${q.printed_no || q.q_no} · ${q.section || ""} · ${q.marks ?? ""}/${q.negative_marks ?? ""}`}
            extra={q.type ? <Tag>{q.type}</Tag> : null}>
            {meta?.dispute ? <Alert type="error" showIcon style={{ marginBottom: 8 }} message={`Answer dispute: answer key ${String(q.answer || "—")}, model answer ${String(meta.dispute.model_answer)}`} description={meta.dispute.issue || "Not yet reviewed."} /> : null}
              {meta?.no_key ? <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={`No answer key in the DB. The solution uses the model's answer: ${String(meta.model_answer)}`} description={meta.issue || undefined} /> : null}
              <Space wrap style={{ marginBottom: 8 }}>
              {meta?.dispute ? <Tag color="red">Answer dispute: answer key {String(q.answer || "—")}, model answer {String(meta.dispute.model_answer)}</Tag> : null}
              {meta?.no_key ? <Tag color="gold">No key: model answer {String(meta.model_answer)}</Tag> : null}
              {meta?.copied_from ? <Tag color="blue">Copied from {meta.copied_from.coll === "questions" ? "bank question" : meta.copied_from.db}</Tag> : null}
              {q.is_scored === false ? <Tag>Not scored: {q.unscored_reason}</Tag> : null}
              {q.has_issue ? <Tag color="volcano">Issue</Tag> : null}
              {!sol ? <Tag color="orange">No solution</Tag> : null}
            </Space>
            {q.paragraph_id && paras.get(q.paragraph_id) ? <div style={{ marginBottom: 8, padding: 8, background: "#fafafa" }}><MathExpression exp={paras.get(q.paragraph_id).content || ""} /></div> : null}
            <MathExpression exp={q.question || ""} />
            {opts.map((k) => (
              <Flex key={k} gap={6} style={{ margin: "4px 0" }}>
                <Text strong>({k})</Text><MathExpression exp={String(q.options[k])} />
              </Flex>
            ))}
            <Title level={5} style={{ marginTop: 8 }}>Answer: {q.answer || "—"}{q.accepted_answers ? ` (also: ${JSON.stringify(q.accepted_answers)})` : ""}{q.answer_range ? ` (range ${JSON.stringify(q.answer_range)})` : ""}</Title>
            {showSol && sol ? (<><Title level={5}>Solution:</Title><div style={{ overflowX: "auto", maxWidth: "100%" }} className="pyq-solution"><MathExpression exp={sol} /></div>
              {meta ? <Text type="secondary" style={{ fontSize: 12 }}>{meta.model} · {meta.prompt_v} · confidence {meta.confidence ?? "—"}</Text> : null}</>) : null}
          </Card>
        );
      })}
      <Pagination current={page} pageSize={PAGE} total={shown.length} showSizeChanger={false} onChange={(p) => { setPage(p); window.scrollTo(0, 0); }} />
    </div>
  );
}
