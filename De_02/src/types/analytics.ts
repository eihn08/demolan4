export interface CsvPreview {
  columns: string[];
  rows: Record<string, string>[];
  total_previewed: number;
}

export interface GateResult {
  gate_id: string;
  status: "AUTO_PASS" | "REQUIRES_APPROVAL" | "HARD_STOP" | "PENDING";
  metrics?: Record<string, unknown>;
  passed_tests?: number;
  total_tests?: number;
  violations: string[];
  recommended_action: string;
}

export interface Skill1Response {
  skill: string;
  status: "COMPLETED" | "HARD_STOP";
  error?: string;
  duration_ms?: number;
  session_id?: string | null;
  source_files?: Record<string, number>;
  pre_cleaning_profile?: {
    total_raw_rows: number;
    null_or_blank_counts: Record<string, number>;
    invalid_value_counts: Record<string, number>;
    duplicate_record_id_rows: number;
    pre_clean_quantity_outliers_count: number;
  };
  post_cleaning_summary?: {
    total_raw_rows: number;
    clean_rows: number;
    quarantine_rows: number;
    duplicate_rows: number;
    control_total_check: string;
    quarantine_reason_breakdown: Record<string, number>;
    status_counts_in_clean: Record<string, number>;
    valid_outliers: {
      count: number;
      revenue_iqr_upper_fence_vnd: number;
      quantity_iqr_upper_fence: number;
      policy: string;
    };
    total_revenue_vnd: number;
    total_gross_profit_vnd: number;
  };
  gate_1: GateResult;
  gate_2?: GateResult;
  previews?: {
    clean: CsvPreview;
    quarantine: CsvPreview;
    duplicates: CsvPreview;
  };
}

export interface Skill2Response {
  skill: string;
  status: string;
  duration_ms?: number;
  revenue_descriptive_stats: {
    unit: string;
    scope: string;
    std_convention: string;
    count: number;
    mean: number;
    median: number;
    std: number;
    min: number;
    P25: number;
    P75: number;
    max: number;
    iqr: number;
    skewness: number;
  };
  charts: {
    chart_1_revenue_distribution: {
      title: string;
      unit: string;
      histogram: {
        bin_start_vnd: number;
        bin_end_vnd: number;
        label: string;
        order_count: number;
      }[];
      boxplot: {
        min: number;
        P25: number;
        median: number;
        P75: number;
        upper_whisker: number;
        max: number;
        valid_outlier_count: number;
      };
    };
    chart_2_monthly_trend_q3_q4: {
      title: string;
      unit: string;
      series_q3_q4: {
        month: string;
        quarter: string;
        completed_orders: number;
        revenue_vnd: number;
        gross_profit_vnd: number;
        gross_margin_pct: number;
      }[];
    };
    chart_3_channel_comparison: {
      title: string;
      primary_comparison: ChannelChartRow[];
      all_channels: ChannelChartRow[];
    };
    chart_4_wait_vs_feedback_scatter: {
      title: string;
      total_valid_pairs: number;
      binned_trend: {
        wait_bin: string;
        order_count: number;
        mean_wait_minutes: number;
        mean_event_score: number;
      }[];
      scatter_points_sample: {
        record_id: string;
        channel: string;
        wait_minutes: number;
        event_score_mean: number;
      }[];
    };
  };
  correlation_wait_vs_event_score: {
    variables: string[];
    scope: string;
    valid_pairs_count: number;
    pearson: { r: number | null; p_value: number | null };
    spearman: { rho: number | null; p_value: number | null };
    recommended_metric: string;
    why_spearman: string;
    interpretation: {
      direction: string;
      strength: string;
      summary_vi: string;
    };
    limitations: string[];
  };
  representative_valid_outliers: {
    record_id: string;
    record_date: string;
    store_id: string;
    unit_name: string;
    region: string;
    menu_id: string;
    item_name: string;
    category: string;
    channel: string;
    segment: string;
    quantity: number;
    unit_price_vnd: number;
    discount_rate: number;
    revenue_vnd: number;
    gross_profit_vnd: number;
    wait_minutes: number;
    explanation_vi: string;
  }[];
  business_hypotheses: {
    id: string;
    statement: string;
    method: string;
    metrics: Record<string, unknown>;
    conclusion: string;
  }[];
}

export interface ChannelChartRow {
  channel: string;
  label_vi: string;
  completed_orders: number;
  revenue_vnd: number;
  gross_profit_vnd: number;
  gross_margin_pct: number;
  aov_vnd: number | null;
  avg_wait_minutes: number;
  avg_discount_pct: number;
  avg_event_score: number | null;
  feedback_rate_pct: number | null;
}

export interface KpiCardItem {
  kpi_id: string;
  name_vi: string;
  kpi_group: string;
  formula: string;
  unit: string;
  data_level: string;
  numerator_definition: string;
  denominator_definition: string;
  zero_denominator_rule: string;
  values: {
    q3_2025: { value: number | null; display_pct: number | null; numerator: number | null; denominator: number | null };
    q4_2025: { value: number | null; display_pct: number | null; numerator: number | null; denominator: number | null };
    full_year_2025: { value: number | null; display_pct: number | null; numerator: number | null; denominator: number | null };
  };
  q4_vs_q3_change: {
    delta: number | null;
    delta_pp: number | null;
    pct_change: number | null;
    pct_change_na_reason: string | null;
  };
  management_meaning_vi: string;
}

export interface DecompositionDimension {
  dimension: string;
  total_delta_vnd: number;
  sum_of_component_deltas_vnd: number;
  reconciled_100_pct: boolean;
  components: {
    group: string;
    q3_revenue_vnd: number;
    q4_revenue_vnd: number;
    delta_vnd: number;
    pct_change: number | null;
    contribution_to_total_delta_pct: number | null;
  }[];
}

export interface Skill3Response {
  skill: string;
  status: string;
  duration_ms?: number;
  applied_settings?: {
    deep_discount_threshold_pct: number;
    deep_discount_orders: number;
    deep_discount_margin_pct: number | null;
    normal_discount_margin_pct: number | null;
    q3_deep_discount_share_pct?: number;
    q4_deep_discount_share_pct?: number;
    q3_avg_discount_pct?: number;
    q4_avg_discount_pct?: number;
    q3_q4_channel_drivers?: Record<
      string,
      {
        q3_revenue_vnd: number;
        q4_revenue_vnd: number;
        delta_revenue_vnd: number;
        q3_avg_discount_pct: number;
        q4_avg_discount_pct: number;
        q3_avg_wait_min: number;
        q4_avg_wait_min: number;
      }
    >;
    primary_decomp_pair: string;
    reviewer_note: string;
  };
  scope_verification: {
    q3_store_count: number;
    q4_store_count: number;
    common_store_count: number;
    same_store_scope_verified: boolean;
    note_vi: string;
  };
  kpis: KpiCardItem[];
  q3_vs_q4_revenue_diagnostic: {
    q3_revenue_vnd: number;
    q4_revenue_vnd: number;
    total_delta_vnd: number;
    total_pct_change: number | null;
    decompositions: Record<string, DecompositionDimension>;
    context_comparison: {
      q3_avg_promo_index: number;
      q4_avg_promo_index: number;
      q3_total_operating_days: number;
      q4_total_operating_days: number;
      note_vi: string;
    };
  };
  wait_time_vs_feedback_by_channel: {
    channels: {
      channel: string;
      completed_orders: number;
      orders_with_feedback: number;
      orders_without_feedback: number;
      feedback_response_rate_pct: number | null;
      avg_wait_minutes_all: number;
      median_wait_minutes_all: number;
      avg_wait_minutes_with_feedback: number | null;
      avg_wait_minutes_without_feedback: number | null;
      wait_gap_feedback_vs_no_feedback_min: number | null;
      avg_event_score_mean: number | null;
      correlation: {
        valid_pairs_count: number;
        pearson_r: number | null;
        spearman_rho: number | null;
        spearman_p_value: number | null;
      };
    }[];
    self_selection_bias: {
      overall_feedback_rate_pct: number;
      unobserved_orders_pct: number;
      explanation_vi: string;
    };
  };
}

export interface QaTestCase {
  test_id: string;
  name: string;
  input_description: string;
  expected_result: string;
  actual_result: string;
  duration_ms: number;
  status: "PASS" | "FAIL";
  replay_metrics?: {
    run_1_ms: number;
    run_2_ms: number;
    unique_keys_run_1: number;
    unique_keys_run_2: number;
    total_revenue_run_1_vnd: number;
    total_revenue_run_2_vnd: number;
    run_1_stats: Record<string, number>;
    run_2_stats: Record<string, number>;
  };
}

export interface Skill4Response {
  skill: string;
  status: string;
  duration_ms?: number;
  summary: {
    passed: number;
    failed: number;
    total: number;
    pass_rate_pct: number;
    total_duration_ms: number;
  };
  test_cases: QaTestCase[];
  gate_3: GateResult;
}

export interface Gate1Config {
  outlier_iqr_multiplier: number;
  max_order_revenue_flag: string;
  max_wait_minutes_flag: string;
  normalize_case_trim: boolean;
}

export interface Gate2Config {
  event_agg_method: "mean" | "last" | "min";
  missing_feedback_mode: "keep_null" | "separate_group";
}

export interface Gate3Config {
  deep_discount_threshold: number;
  primary_decomp_pair: "channel_category" | "region_segment";
  reviewer_note: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  version: number;
  gate: string;
  action_type: "APPROVE" | "REJECT_ADJUST" | "RERUN_OK" | "START" | "ERROR";
  message: string;
}

export type PipelineStage =
  | "IDLE"
  | "RUNNING_S1"
  | "WAIT_GATE_1"
  | "ADJUSTING_GATE_1"
  | "RUNNING_S2"
  | "WAIT_GATE_2"
  | "ADJUSTING_GATE_2"
  | "RUNNING_S3"
  | "RUNNING_S4"
  | "WAIT_GATE_3"
  | "ADJUSTING_GATE_3"
  | "DONE"
  | "STOPPED";
