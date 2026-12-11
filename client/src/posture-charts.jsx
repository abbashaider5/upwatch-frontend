import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export default function PostureCharts({ distribution, trend }) {
  return <div className="form-grid">
    <section className="panel"><h2>Grade distribution</h2>
      <div className="chart"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={distribution}><CartesianGrid vertical={false} stroke="#d7dfe7"/>
          <XAxis dataKey="label"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" name="Websites" fill="#244d76" isAnimationActive={false}/>
        </BarChart>
      </ResponsiveContainer></div>
    </section>
    <section className="panel"><h2>Average score · 30 days</h2>
      {trend.length ? <div className="chart"><ResponsiveContainer width="100%" height="100%">
        <LineChart data={trend}><CartesianGrid vertical={false} stroke="#d7dfe7"/><XAxis dataKey="_id" minTickGap={30}/>
          <YAxis domain={[0, 100]}/><Tooltip formatter={value => Math.round(value)}/>
          <Line type="linear" dataKey="score" name="Average score" stroke="#277251" isAnimationActive={false} dot={trend.length === 1}/>
        </LineChart>
      </ResponsiveContainer></div> : <p>No reports yet.</p>}
    </section>
  </div>;
}
