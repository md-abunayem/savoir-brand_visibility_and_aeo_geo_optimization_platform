"""Local evaluator regression tests; fixtures are not model benchmark results."""
import copy
import json
import unittest

import evaluate as ev


class EvaluationTests(unittest.TestCase):
    def record(self, model="gpt-6-luna"):
        case = ev.cases()[0]
        return {"case_id": case["id"], "input_sha256": ev.fingerprint(case), "operation_id": "fixture-op", "attempt": 1,
                "requested_model": model, "effort": "low", "latency_ms": 20, "request_success": True, "fallback": False,
                "response": {"model": model, "status": "completed", "service_tier": "default",
                             "usage": {"input_tokens": 12000, "output_tokens": 1000,
                                       "input_tokens_details": {"cached_tokens": 4000, "cache_write_tokens": 7000, "cache_write_tokens_details": {"ttl_30m_tokens": 3000, "ttl_12h_tokens": 4000}},
                                       "output_tokens_details": {"reasoning_tokens": 700}},
                             "output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps({**case["expected"], "text": ""})}]}]}}

    def test_dataset(self):
        data = ev.cases()
        self.assertEqual(len(data), 66)
        self.assertEqual(len({c["task"] for c in data}), 11)
        self.assertEqual(sum(c["split"] == "holdout" for c in data), 22)

    def test_labels_are_not_in_request(self):
        case = ev.cases()[0]
        req = ev.request(case, "gpt-4o", "omit")
        self.assertEqual(req["body"]["model"], "gpt-4o-2024-08-06")
        self.assertNotIn("expected", req["body"])
        self.assertNotIn("tools", req["body"])
        self.assertNotIn("reasoning", req["body"])

    def test_invalid_efforts(self):
        for model, effort in [("gpt-6.2-sol", "none"), ("gpt-4o", "low"), ("gpt-5-nano", "none"), ("gpt-5.4-mini", "max")]:
            with self.assertRaises(ValueError):
                ev.request(ev.cases()[0], model, effort)

    def test_all_oracle_labels_and_negative_controls(self):
        for case in ev.cases():
            output = {**copy.deepcopy(case["expected"]), "text": "Insufficient evidence. Review the supplied observation." if case["human_review_required"] else ""}
            self.assertTrue(ev.grade(case, output)["deterministic_pass"], case["id"])
            output["labels"] = ["wrong-label"]
            self.assertFalse(ev.grade(case, output)["deterministic_pass"], case["id"])

    def test_schema_rejects_extras_booleans_nan_and_missing(self):
        good = {"labels": [], "evidence_urls": [], "value": None, "text": ""}
        for bad in [{**good, "extra": 1}, {**good, "value": True}, {**good, "value": float("nan")}, {"labels": []}, None]:
            self.assertFalse(ev.valid_output(bad))

    def test_cache_writes_and_reasoning_not_double_counted(self):
        # 1000 ordinary + 4000 read + 3000 30m write + 4000 12h write.
        result = ev.cost(self.record())
        self.assertAlmostEqual(result["total_usd"], .002015)
        self.assertEqual(result["reasoning_tokens"], 700)

    def test_missing_usage_unknown_cost(self):
        record = self.record()
        del record["response"]["usage"]
        self.assertIsNone(ev.cost(record)["total_usd"])

    def test_missing_writes_unknown_cost(self):
        record = self.record()
        del record["response"]["usage"]["input_tokens_details"]["cache_write_tokens"]
        self.assertIsNone(ev.cost(record)["total_usd"])

    def test_unreconciled_search_and_unpriced_tools(self):
        record = self.record()
        record["response"]["output"].append({"type": "web_search_call", "action": {"type": "search"}})
        self.assertIsNone(ev.cost(record)["total_usd"])
        record["search_billing_reconciled"] = True
        self.assertAlmostEqual(ev.cost(record)["total_usd"], .012015)
        record["response"]["output"].append({"type": "code_interpreter_call"})
        self.assertIsNone(ev.cost(record)["total_usd"])

    def test_mismatched_model_and_tier_unknown(self):
        record = self.record()
        record["response"]["model"] = "gpt-6.2-sol"
        self.assertIsNone(ev.cost(record)["total_usd"])
        record = self.record()
        record["response"]["service_tier"] = "flex"
        self.assertIsNone(ev.cost(record)["total_usd"])

    def test_retry_cost_and_quality_denominator(self):
        first, second = self.record(), self.record()
        first["request_success"] = False
        second["attempt"] = 2
        result = ev.score_records([first, second])["ranking"][0]
        self.assertEqual(result["acceptable_operations"], 1)
        self.assertEqual(result["retry_operation_rate"], 1)
        self.assertAlmostEqual(result["cost_per_acceptable_operation_usd"], .00403)
        self.assertFalse(result["complete_dataset"])

    def test_review_required_and_refusal_fails(self):
        record = self.record()
        case = next(c for c in ev.cases() if c["human_review_required"])
        record.update(case_id=case["id"], input_sha256=ev.fingerprint(case))
        record["response"]["output"][0]["content"][0]["text"] = json.dumps({**case["expected"], "text": "Check the supplied evidence."})
        self.assertFalse(ev.score_records([record])["attempts"][0]["quality_acceptable"])
        record["human_review"] = {"reviewer": "fixture-reviewer", "approved": True, "score": 9, "unsupported_claims": 0, "total_claims": 1}
        self.assertTrue(ev.score_records([record])["attempts"][0]["quality_acceptable"])
        record["response"]["status"] = "incomplete"
        self.assertFalse(ev.score_records([record])["attempts"][0]["quality_acceptable"])

    def test_duplicate_attempt_and_wrong_input_rejected(self):
        record = self.record()
        with self.assertRaises(ValueError):
            ev.score_records([record, record])
        record["input_sha256"] = "wrong"
        with self.assertRaises(ValueError):
            ev.score_records([record])


if __name__ == "__main__":
    unittest.main()
