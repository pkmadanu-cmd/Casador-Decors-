"""Read-only import of the supplied Quote Maker workbook. Run with the original XLSX."""
import datetime, json, re, sys
from pathlib import Path
import openpyxl
source=Path(sys.argv[1])
w=openpyxl.load_workbook(source,read_only=True,data_only=True)
def key(x):
 return re.sub(r'[^a-z0-9]+','_',str(x).lower()).strip('_') if x else ''
def value(v):
 if isinstance(v,(datetime.datetime,datetime.date)):return v.isoformat()
 return v
def records(sheet):
 it=iter(w[sheet].values); hs=list(map(key,next(it)))
 for n,row in enumerate(it,2):
  data={h:value(v) for h,v in zip(hs,row) if h and v is not None}
  if data: yield n,data
master=[{**r,'id':f'M{n:04d}','excel_row':n} for n,r in records('Master_Data') if r.get('master_type')]
settings={key(k):value(v) for k,v,*_ in list(w['Settings'].values)[1:] if k}
customers=[{**r,'id':f'C{n:04d}'} for n,r in records('Customer_Master') if r.get('customer_name')]
items={}
for n,row in records('Quotation_Item_Register'):
 if not row.get('quotation_number'):continue
 it=json.loads(row.pop('item_data_json','{}') or '{}')
 calc=json.loads(row.pop('calculation_json','{}') or '{}')
 # Keep original stored amounts separate from any estimate produced by the new engine.
 obj={'id':f'I{n:04d}','source':'excel','original':it,'calculation':calc,'register':row,
      'doorName':row.get('door_name',''),'type':row.get('item_type','SET'),'height':row.get('entered_height',0),'heightUnit':row.get('height_unit','MM'),'width':row.get('entered_width',0),'widthUnit':row.get('width_unit','MM'),
      'qty':row.get('quantity',0),'qtyUnit':row.get('quantity_unit','SETS'),'description':row.get('description_specification',''),
      'basicBefore':it.get('rateBeforeCommission',row.get('basic_rate',0)),'marginPct':row.get('negotiation_dealer_commission',it.get('negotiationCommissionPercent',0)),
      'basic':row.get('quotation_basic_rate',it.get('quotationBasicRate',row.get('basic_rate',0))),'fixing':row.get('fixing_rate',0),
      'rate':row.get('total_rate',0),'amount':row.get('amount',0),'fixingSource':row.get('fixing_rate_source','MANUAL'),'fixingType':row.get('fixing_type','')}
 items.setdefault(row['quotation_number'],[]).append(obj)
quotes=[]
for n,r in records('Quotation_Register'):
 if not r.get('quotation_number'): continue
 no=r['quotation_number']
 quotes.append({'id':no.replace('/','-'),'source':'excel','no':no,'date':str(r.get('quotation_date',''))[:10],'customerId':str(r.get('customer_id','')),'customerName':r.get('customer_name',''),
  'address':r.get('customer_address',''),'gstin':r.get('gstin',''),'contact':r.get('contact_person',''),'mobile':r.get('mobile_number',''),'site':r.get('project_site_name',''),'siteAddress':r.get('site_address',''),
  'preparedBy':r.get('prepared_by',r.get('created_by','')),'gstType':r.get('gst_type','CGST/SGST'),'gstRate':r.get('gst_rate',18),'discountType':r.get('discount_type','NONE'),'discountValue':r.get('discount_value',0),
  'paymentMode':r.get('payment_mode','FULL AMOUNT'),'taxPortionType':r.get('tax_portion_type','FULL'),'taxPortionValue':r.get('tax_portion_value',0),'roundOff':r.get('round_off',0),'roundMode':'MANUAL',
  'status':r.get('status','DRAFT'),'terms':settings.get('terms_and_conditions',''),'validity':str(r.get('validity_date',''))[:10],
  'totals':{'subtotal':r.get('subtotal',0),'discount':r.get('discount_amount',0),'taxable':r.get('taxable_amount',0),'cgst':r.get('cgst_amount',0),'sgst':r.get('sgst_amount',0),'igst':r.get('igst_amount',0),'tax':r.get('tax_amount',0),'beforeRound':r.get('total_before_round_off',0),'roundOff':r.get('round_off',0),'grand':r.get('grand_total',0)},
  'items':items.get(no,[]),'register':r})
output={'source':source.name,'settings':settings,'masterRows':master,'customers':customers,'quotes':quotes}
Path(__file__).with_name('excel-data.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
print('Imported',len(master),'master rows,',len(customers),'customers,',len(quotes),'quotations,',sum(len(q['items']) for q in quotes),'items')
for q in quotes:
 print(q['no'],q['totals']['subtotal'],round(sum(i['amount'] for i in q['items']),2),q['totals']['grand'])
