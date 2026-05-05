"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart as RechartsRadar,
  ResponsiveContainer,
} from "recharts";

interface DomainScore {
  domain: string;
  iq: number | null;
}

export function DomainRadar({ data }: { data: DomainScore[] }) {
  const chartData = data.map((d) => ({
    domain: d.domain,
    iq: d.iq ?? 0,
    fullMark: 145,
  }));
  return (
    <ResponsiveContainer width="100%" height={300}>
      <RechartsRadar data={chartData}>
        <PolarGrid stroke="#2a2a31" />
        <PolarAngleAxis
          dataKey="domain"
          tick={{ fill: "#9ea0a6", fontSize: 11 }}
        />
        <PolarRadiusAxis
          domain={[55, 145]}
          tick={{ fill: "#6c6e76", fontSize: 10 }}
          axisLine={false}
          tickCount={5}
        />
        <Radar
          name="IQ"
          dataKey="iq"
          stroke="#6fd3d6"
          fill="#6fd3d6"
          fillOpacity={0.18}
        />
      </RechartsRadar>
    </ResponsiveContainer>
  );
}
