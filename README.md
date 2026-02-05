libops
npm run start:dev

localhost:3000/ui
http://192.168.130.92:3000/ui

> /gen 取得 runId
RUNID=$(curl -s http://localhost:3000/gen \
  -H 'Content-Type: application/json' \
  -d "$(jq -n --rawfile reg /Users/moss/Documents/ETC/ACVP-Server/gen-val/json-files/SHA3-384-2.0/registration.json '{registrationJson:$reg}')" \
| jq -r '.runId')

echo "$RUNID"

> 取 prompt
curl -s "http://localhost:3000/runs/$RUNID/artifacts/prompt" | jq

>以 expectedResults.json 模擬 IUT：直接上傳做 validate
ANS="/Users/moss/Documents/ETC/genval-runs/$RUNID/expectedResults.json"

curl -s -X POST "http://localhost:3000/runs/$RUNID/validate" \
  -F "submittedAnswers=@$ANS;type=application/json" \
| jq

> 取 validation
curl -s "http://localhost:3000/runs/$RUNID/artifacts/validation" | jq


> 取 summary
RUNID=
curl -s "http://localhost:3000/runs/$RUNID" | jq