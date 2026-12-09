import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VisitorFormFields, missingRequiredField } from './VisitorFormFields';
import type { FormField } from '../types/expolead';

const fields:FormField[] = [
  {id:'fld_name',type:'short_text',label:'Your preferred name',required:true},
  {id:'fld_phone',type:'phone',label:'Contact number',required:false},
  {id:'custom',type:'multiple_choice',label:'Which solution?',required:true,options:['Equipment','Consulting']},
  {id:'tracking',type:'hidden_campaign',label:'Tracking only',required:false},
  {id:'consent',type:'consent',label:'Handled separately',required:true},
];
const contact = {fullName:'Alex',phone:'712345678',email:'',company:'',position:''};
test('public form uses edited labels, choices and configured field order', () => {
  const html=renderToStaticMarkup(<VisitorFormFields fields={fields} contact={contact} onContact={()=>{}} countryCode="+254" onCountryCode={()=>{}} countries={[{code:'+254',label:'KE +254'}]} answers={{}} onAnswer={()=>{}} interests={[]} onInterests={()=>{}} interestOptions={[]} accentColor="#191A1E" />);
  assert.ok(html.includes('Your preferred name'));
  assert.ok(html.includes('Equipment'));
  assert.ok(html.includes('Consulting'));
  assert.ok(html.indexOf('data-field-id="fld_phone"') < html.indexOf('data-field-id="custom"'));
  assert.ok(!html.includes('Tracking only'));
  assert.ok(!html.includes('Handled separately'));
});
test('required custom answers and interest choices are validated', () => {
  assert.equal(missingRequiredField(fields,contact,{},undefined,[])?.id,'custom');
  assert.equal(missingRequiredField(fields,contact,{custom:'Equipment'},undefined,[]),undefined);
  assert.equal(missingRequiredField(fields,contact,{},'custom',['Equipment']),undefined);
});
