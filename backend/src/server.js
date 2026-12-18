// Alleen voor lokaal draaien zonder Vercel (npm start). Op Vercel wordt app.js gebruikt.
import app from './app.js'

const port = Number(process.env.PORT) || 3000
app.listen(port, () => console.log(`ICTmyday API draait op poort ${port}`))
