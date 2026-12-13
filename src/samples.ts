import type { Role } from './report.ts'

export type SampleFixture = {
  name: [string, string]
  role: Role
  messages: string[]
}

export const samples: SampleFixture[] = [
  {
    name: ['School flood', 'स्कूल के पास बाढ़'],
    role: 'remote',
    messages: [
      'I’m in Ghaziabad. A forwarded message says children are stuck near Gate 2 of a school in Delhi.',
      'Paani badh raha hai. Doosre message mein Gate 4 likha hai.',
    ],
  },
  {
    name: ['Road accident', 'सड़क दुर्घटना'],
    role: 'here',
    messages: [
      'Sadak par accident hua hai. Ek person injured hai.',
      'A witness reports a road accident on Station Road, Noida.',
    ],
  },
  {
    name: ['Water shortage', 'पानी की कमी'],
    role: 'remote',
    messages: ['गाज़ियाबाद में शिविर में पीने का पानी कम है। हमें पानी चाहिए। शिविर का नाम पता नहीं है।'],
  },
  {
    name: ['Repeated message', 'दोहराया संदेश'],
    role: 'unsure',
    messages: ['दो लोग पुल के पास फँसे हैं।', 'दो लोग पुल के पास फँसे हैं।'],
  },
  {
    name: ['Offer to donate', 'दान की पेशकश'],
    role: 'here',
    messages: ['Hum dry food packets donate kar sakte hain. Collection point kahan milega?'],
  },
]
