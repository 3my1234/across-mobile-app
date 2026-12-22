import React, {useEffect, useRef, useState} from 'react';
import {FlatList,Modal,Pressable,StyleSheet,TextInput,View,useWindowDimensions} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {KeyboardFrame} from './KeyboardFrame';
import {askATL, askSuggestions, savedAskLanguage, saveAskLanguage, type AskLanguage, type AskRole, type AskTurn} from './askClient';

// The small "Ask" button that opens Ask ATL, for page headers.
export function AskButton({onPress, compact = false}: {onPress: () => void; compact?: boolean}) {
  const c = useAccountDesign(), narrow = useWindowDimensions().width < 340 || compact;
  // An ATL badge with "Ask ATL"; narrow phones and compact headers show only the badge so the header never crowds.
  return <Pressable accessibilityRole="button" accessibilityLabel="Ask ATL: get help using the app" hitSlop={6} onPress={onPress} style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36, minWidth: 36, paddingLeft: 4, paddingRight: narrow ? 4 : 11, borderRadius: 18, borderWidth: 1, borderColor: c.accent}}>
    <View style={{minWidth: 28, height: 26, paddingHorizontal: 4, borderRadius: 7, backgroundColor: '#0E7A57', alignItems: 'center', justifyContent: 'center'}}><Text style={{fontSize: 10.5, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.2}}>ATL</Text></View>{!narrow && <Text style={{fontSize: 12.5, fontWeight: '800', color: c.accent}}>Ask ATL</Text>}
  </Pressable>;
}

// Ask ATL: questions about using the app, answered in plain English or Pidgin, with
// buttons that open the right page. Nothing is kept after it closes.
export function AskATL({token, role, screen, onClose, onGo}: {token: string; role: AskRole; screen: string; onClose: () => void; onGo: (target: string) => void}) {
  const c = useAccountDesign(), inset = useSafeAreaInsets();
  const [language, setLanguage] = useState<AskLanguage>('english'), [turns, setTurns] = useState<AskTurn[]>([]);
  const [draft, setDraft] = useState(''), [asking, setAsking] = useState(''), [error, setError] = useState('');
  const alive = useRef(true), list = useRef<FlatList<AskTurn>>(null);
  useEffect(() => {void savedAskLanguage().then(value => {if (alive.current) setLanguage(value);}); return () => {alive.current = false;};}, []);
  const pidgin = language === 'pidgin';
  const choose = (value: AskLanguage) => {setLanguage(value); saveAskLanguage(value);};
  async function ask(text = draft) {
    const question = text.trim();
    if (!question || asking) return;
    setAsking(question); setError(''); setDraft('');
    try {
      const reply = await askATL(token, question, language, role, screen, turns);
      if (!alive.current) return;
      setTurns(previous => [...previous, {question, reply}]);
      setTimeout(() => list.current?.scrollToEnd({animated: true}), 80);
    } catch (problem) {
      if (!alive.current) return;
      setDraft(question);
      setError(problem instanceof Error ? problem.message : 'Ask ATL could not answer just now. Please try again.');
    } finally {if (alive.current) setAsking('');}
  }
  const bubble = (text: string) => <View style={[styles.mine, {backgroundColor: c.accent}]}><Text style={{color: c.dark ? '#08261D' : '#FFFFFF'}}>{text}</Text></View>;
  const renderTurn = ({item}: {item: AskTurn}) => <View style={{gap: 8}}>
    {bubble(item.question)}
    <View style={[styles.reply, {backgroundColor: c.surface, borderColor: c.line}]}>
      <Text style={{lineHeight: 21}}>{item.reply.answer}</Text>
      {item.reply.steps.map((step, index) => <View key={index} style={{flexDirection: 'row', gap: 8}}>
        <Text style={[styles.number, {backgroundColor: c.soft, color: c.accent}]}>{index + 1}</Text><Text style={{flex: 1, lineHeight: 20}}>{step}</Text>
      </View>)}
      {!!item.reply.actions.length && <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2}}>{item.reply.actions.map(action => <Pressable key={action.target} accessibilityRole="button" accessibilityLabel={`${action.label}. Opens that page`} onPress={() => {onClose(); onGo(action.target);}} style={[styles.action, {backgroundColor: '#00875E'}]}><Text style={{color: '#FFFFFF', fontWeight: '800', fontSize: 13}}>{action.label}</Text><Ionicons name="arrow-forward" size={15} color="#FFFFFF"/></Pressable>)}</View>}
    </View>
  </View>;
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <KeyboardFrame style={{flex: 1, backgroundColor: c.background, paddingTop: inset.top}}>
      <View style={[styles.header, {borderBottomColor: c.line}]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close Ask ATL" hitSlop={8} onPress={onClose} style={styles.icon}><Ionicons name="close" size={24} color={c.text}/></Pressable>
        <View style={{flex: 1}}><Text style={{fontSize: 17, fontWeight: '800'}}>Ask ATL</Text><Text style={{fontSize: 11, color: c.muted}}>{pidgin ? 'Ask me how to use the app' : 'Help with using the app'}</Text></View>
        <View accessibilityRole="radiogroup" style={[styles.toggle, {borderColor: c.line}]}>{(['english', 'pidgin'] as const).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{checked: language === value}} onPress={() => choose(value)} style={[styles.toggleItem, language === value && {backgroundColor: '#00875E'}]}><Text style={{fontSize: 12, fontWeight: '800', color: language === value ? '#FFFFFF' : c.muted}}>{value === 'english' ? 'English' : 'Pidgin'}</Text></Pressable>)}</View>
      </View>
      <FlatList ref={list} data={turns} keyExtractor={(_item, index) => String(index)} renderItem={renderTurn} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 14, gap: 14, flexGrow: 1}}
        ListHeaderComponent={<View style={{gap: 10, marginBottom: turns.length ? 4 : 0}}>
          <View style={[styles.reply, {backgroundColor: c.surface, borderColor: c.line}]}><Text style={{lineHeight: 21}}>{pidgin ? 'How far! I be ATL helper. Ask me anything about how to use this app, I go show you where to tap.' : 'Hello! I am the ATL helper. Ask me how to do anything in this app and I will show you where to tap.'}</Text></View>
          {!turns.length && <View style={{gap: 8}}>{askSuggestions(role, language).map(question => <Pressable key={question} accessibilityRole="button" disabled={!!asking} onPress={() => void ask(question)} style={[styles.suggestion, {borderColor: c.line, backgroundColor: c.surface}]}><Ionicons name="help-circle-outline" size={18} color={c.accent}/><Text style={{flex: 1}}>{question}</Text></Pressable>)}</View>}
        </View>}
        ListFooterComponent={<View style={{gap: 8}}>
          {!!asking && <>{bubble(asking)}<View style={[styles.reply, {backgroundColor: c.surface, borderColor: c.line, flexDirection: 'row', alignItems: 'center'}]}><AtlSpinner color={c.accent}/><Text style={{color: c.muted}}>{pidgin ? 'I dey find answer…' : 'Finding the answer…'}</Text></View></>}
          {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}
        </View>}/>
      <Text style={{fontSize: 10.5, color: c.muted, textAlign: 'center', paddingHorizontal: 16}}>{pidgin ? 'Na AI dey answer, e fit make mistake. No ever share your password, OTP or PIN.' : 'Answers come from AI and can be wrong. Never share your password, OTP or PIN.'}</Text>
      <View style={[styles.composer, {borderTopColor: c.line, paddingBottom: Math.max(inset.bottom, 8)}]}>
        <TextInput value={draft} onChangeText={setDraft} maxLength={500} multiline placeholder={pidgin ? 'Type your question…' : 'Type your question…'} placeholderTextColor={c.muted} accessibilityLabel="Your question" style={[styles.input, {color: c.text, backgroundColor: c.surface, borderColor: c.line}]}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Ask" disabled={!draft.trim() || !!asking} onPress={() => void ask()} style={[styles.send, {backgroundColor: draft.trim() && !asking ? '#00875E' : c.line}]}><Ionicons name="arrow-up" size={20} color="#FFFFFF"/></Pressable>
      </View>
    </KeyboardFrame>
  </Modal>;
}
const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth},
  icon: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'},
  toggle: {flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 2},
  toggleItem: {minHeight: 34, paddingHorizontal: 10, borderRadius: 10, justifyContent: 'center'},
  mine: {alignSelf: 'flex-end', maxWidth: '85%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 16, borderBottomRightRadius: 4},
  reply: {alignSelf: 'flex-start', maxWidth: '95%', padding: 12, borderRadius: 16, borderBottomLeftRadius: 4, borderWidth: 1, gap: 8},
  number: {width: 22, height: 22, borderRadius: 11, textAlign: 'center', fontWeight: '800', fontSize: 12, lineHeight: 22, overflow: 'hidden'},
  action: {flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20},
  suggestion: {flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, minHeight: 48},
  composer: {flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth},
  input: {flex: 1, minHeight: 44, maxHeight: 110, borderRadius: 22, borderWidth: 1, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 14},
  send: {width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center'},
});
