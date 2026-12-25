import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

export default function BreakdownChart({ data, colors, dataKey, ...style }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          dataKey={dataKey}
          label={(entry) => `${entry.name}: ${entry[dataKey]}`}
          {...style}
        >
          {data.map((_, index) => (
            <Cell key={index} fill={colors[index % colors.length]} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>
    </ResponsiveContainer>
  );
}
