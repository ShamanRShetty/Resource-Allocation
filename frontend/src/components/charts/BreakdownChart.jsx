import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
export default function BreakdownChart({ data, colors, dataKey }) {
  return (
    <div className="breakdown">
      <div>
        <ResponsiveContainer width="100%" height={210}>
          <PieChart>
            <Pie
              data={data}
              dataKey={dataKey}
              innerRadius="60%"
              outerRadius="92%"
              paddingAngle={data.length > 1 ? 2 : 0}
              isAnimationActive={false}
            >
              {data.map((entry, index) => (
                <Cell
                  aria-label={`${entry.name || 'Unknown'} ${entry[dataKey]}`}
                  key={entry.name}
                  fill={colors[index % colors.length]}
                />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul>
        {data.map((entry, i) => (
          <li key={entry.name}>
            <span style={{ background: colors[i % colors.length] }} />
            {entry.name || 'Unknown'}
            <strong>{entry[dataKey]?.toLocaleString()}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
