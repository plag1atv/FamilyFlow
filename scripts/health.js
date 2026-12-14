const r=await fetch(`http://127.0.0.1:${process.env.PORT}/health`,{signal:AbortSignal.timeout(3000)});
if(!r.ok) process.exit(1);
