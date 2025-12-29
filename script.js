const messagesContainer = document.getElementById('messages-container');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const stopBtn = document.getElementById('stop-btn');
const attachBtn = document.getElementById('attach-btn');
const voiceBtn = document.getElementById('voice-btn');
const welcomeScreen = document.getElementById('welcome-screen');
const modelSelector = document.getElementById('model-selector');
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeModal = document.getElementById('close-modal');
const saveSettings = document.getElementById('save-settings');
const apiKeyInput = document.getElementById('api-key-input');
const voiceSelector = document.getElementById('voice-selector');
const testVoiceBtn = document.getElementById('test-voice-btn');
const clearChatBtn = document.getElementById('clear-chat-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const chatHistoryList = document.getElementById('chat-history-list');
const historySearchInput = document.getElementById('history-search-input');
const personalityMode = document.getElementById('personality-mode');
const exportChatBtn = document.getElementById('export-chat-btn');
const sidebar = document.getElementById('sidebar');
const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
const openSidebarBtn = document.getElementById('open-sidebar-btn');
const voiceVisualizer = document.getElementById('voice-visualizer');

// --- Inicialización de Voz (Definir antes de usar) ---
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
let recognition;
let isListening = false;
let isVoiceEnabled = localStorage.getItem('voice_enabled') !== 'false'; // Cargar preferencia
let isWaitingForResponse = false;
let abortController = null;

let apiKey = localStorage.getItem('openrouter_api_key') || '';
let lastModel = localStorage.getItem('last_selected_model') || 'openrouter/auto-free';
let selectedVoiceName = localStorage.getItem('selected_voice') || '';
let selectedPersonality = localStorage.getItem('selected_personality') || 'professional';
let chatHistory = JSON.parse(localStorage.getItem('chat_history') || '[]');
let savedChats = JSON.parse(localStorage.getItem('saved_chats') || '[]');
let allModels = [];

// Initialize
if (apiKey) {
    apiKeyInput.value = apiKey;
    loadAllModels();
}

personalityMode.value = selectedPersonality;

// Cargar historial visualmente
if (chatHistory.length > 0) {
    welcomeScreen.style.display = 'none';
    chatHistory.forEach(msg => {
        appendMessage(msg.role === 'assistant' ? 'ai' : 'user', msg.content, null, false);
    });
}

renderSavedChats();

// Cargar tema guardado
const savedTheme = localStorage.getItem('theme') || 'dark-mode';
document.body.className = savedTheme;
updateThemeIcon();

// Actualizar icono de voz según preferencia guardada
if (!isVoiceEnabled) {
    voiceToggle.querySelector('i').className = 'fa-solid fa-volume-xmark';
}

// Sidebar Toggle
toggleSidebarBtn.onclick = () => {
    sidebar.classList.add('collapsed');
    openSidebarBtn.style.display = 'flex';
};

openSidebarBtn.onclick = () => {
    sidebar.classList.remove('collapsed');
    openSidebarBtn.style.display = 'none';
};

personalityMode.onchange = () => {
    localStorage.setItem('selected_personality', personalityMode.value);
    showToast(`Modo ${personalityMode.options[personalityMode.selectedIndex].text} activado`);
};

function updateThemeIcon() {
    const icon = themeToggle.querySelector('i');
    if (document.body.classList.contains('dark-mode')) {
        icon.className = 'fa-solid fa-moon';
    } else {
        icon.className = 'fa-solid fa-sun';
    }
}

// Cargar voces disponibles
function loadVoices() {
    if (!synth) return;
    const voices = synth.getVoices();
    voiceSelector.innerHTML = '';
    
    // Filtrar voces: Español (España y Latam) e Inglés
    const filteredVoices = voices.filter(v => 
        v.lang.includes('es') || v.lang.includes('en')
    );
    
    // Ordenar: 
    // 1. Las que dicen "Natural" o "Neural" (Edge/Google)
    // 2. Por idioma (Español primero, luego Inglés)
    filteredVoices.sort((a, b) => {
        const aNeural = (a.name.includes('Natural') || a.name.includes('Neural') || a.name.includes('Google')) ? 1 : 0;
        const bNeural = (b.name.includes('Natural') || b.name.includes('Neural') || b.name.includes('Google')) ? 1 : 0;
        
        if (aNeural !== bNeural) return bNeural - aNeural;
        
        const aEs = a.lang.includes('es') ? 1 : 0;
        const bEs = b.lang.includes('es') ? 1 : 0;
        return bEs - aEs;
    });

    filteredVoices.forEach(voice => {
        const option = document.createElement('option');
        option.value = voice.name;
        
        let label = voice.name;
        if (voice.name.includes('Natural')) label = "🌟 " + label;
        if (voice.lang.includes('es-MX')) label += " (México 🇲🇽)";
        else if (voice.lang.includes('es-ES')) label += " (España 🇪🇸)";
        else if (voice.lang.includes('es-US')) label += " (EE.UU Latam 🇺🇸)";
        else if (voice.lang.includes('en-US')) label += " (EE.UU 🇺🇸)";
        else if (voice.lang.includes('en-GB')) label += " (Reino Unido 🇬🇧)";
        
        option.textContent = label;
        if (voice.name === selectedVoiceName) option.selected = true;
        voiceSelector.appendChild(option);
    });
}

testVoiceBtn.onclick = () => {
    const testText = voiceSelector.value.toLowerCase().includes('en') 
        ? "Hello! This is how I sound in English. Do you like it?" 
        : "¡Hola! Así es como suena mi voz en español. ¿Qué te parece?";
    speakText(testText);
};

// Chrome y otros navegadores cargan las voces de forma asíncrona
if (synth && synth.onvoiceschanged !== undefined) {
    synth.onvoiceschanged = loadVoices;
}
loadVoices();

voiceSelector.onchange = () => {
    selectedVoiceName = voiceSelector.value;
    localStorage.setItem('selected_voice', selectedVoiceName);
};

async function loadAllModels() {
    try {
        const response = await fetch('https://openrouter.ai/api/v1/models');
        const data = await response.json();
        allModels = data.data;
        renderModels(allModels);
    } catch (error) {
        console.error('Error al cargar modelos:', error);
    }
}

function renderModels(models) {
    modelSelector.innerHTML = '';

    // Sort models: free first, then by name
    const sorted = [...models].sort((a, b) => {
        const aFree = a.id.endsWith(':free');
        const bFree = b.id.endsWith(':free');
        if (aFree && !bFree) return -1;
        if (!aFree && bFree) return 1;
        return a.name.localeCompare(b.name);
    });

    const freeGroup = document.createElement('optgroup');
    freeGroup.label = 'Modelos Gratuitos';
    const paidGroup = document.createElement('optgroup');
    paidGroup.label = 'Modelos de Pago';

    sorted.forEach(model => {
        const opt = document.createElement('option');
        opt.value = model.id;
        const price = model.pricing.prompt === "0" ? '(Gratis)' : `$${(parseFloat(model.pricing.prompt) * 1000000).toFixed(2)}/M tokens`;
        opt.innerText = `${model.name} ${price}`;

        if (model.pricing.prompt === "0") {
            freeGroup.appendChild(opt);
        } else {
            paidGroup.appendChild(opt);
        }
    });

    if (freeGroup.children.length > 0) modelSelector.appendChild(freeGroup);
    if (paidGroup.children.length > 0) modelSelector.appendChild(paidGroup);

    // Restaurar el último modelo seleccionado
    if (lastModel) {
        modelSelector.value = lastModel;
    }
}

// Model Selector Change Handler
modelSelector.addEventListener('change', (e) => {
    lastModel = e.target.value;
    localStorage.setItem('last_selected_model', lastModel);
});

// Model Search Filter
const modelSearch = document.getElementById('model-search');
modelSearch.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const filtered = allModels.filter(m =>
        m.name.toLowerCase().includes(term) ||
        m.id.toLowerCase().includes(term)
    );
    renderModels(filtered);
});

// Auto-resize textarea
userInput.addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = (this.scrollHeight) + 'px';
});

// Modal handlers
settingsBtn.onclick = () => settingsModal.style.display = 'block';
closeModal.onclick = () => settingsModal.style.display = 'none';
window.onclick = (event) => {
    if (event.target == settingsModal) settingsModal.style.display = 'none';
};

saveSettings.onclick = () => {
    apiKey = apiKeyInput.value.trim();
    localStorage.setItem('openrouter_api_key', apiKey);
    settingsModal.style.display = 'none';
    showToast('Configuración guardada', 'success');
};

function setPrompt(text) {
    userInput.value = text;
    userInput.style.height = 'auto';
    userInput.style.height = (userInput.scrollHeight) + 'px';
}

clearChatBtn.onclick = () => {
    if (confirm('¿Estás seguro de que quieres borrar todo el historial de chat?')) {
        startNewChat();
        showToast('Historial borrado', 'success');
    }
};

newChatBtn.onclick = () => {
    if (chatHistory.length > 0) {
        saveCurrentChat();
    }
    startNewChat();
    showToast('Nuevo chat iniciado', 'success');
};

function saveCurrentChat() {
    const firstUserMsg = chatHistory.find(m => m.role === 'user');
    const title = firstUserMsg ? firstUserMsg.content.substring(0, 30) + '...' : 'Chat sin título';
    
    const chatToSave = {
        id: Date.now(),
        title: title,
        history: [...chatHistory]
    };
    
    savedChats.unshift(chatToSave);
    localStorage.setItem('saved_chats', JSON.stringify(savedChats));
    renderSavedChats();
}

function renderSavedChats(filter = '') {
    chatHistoryList.innerHTML = '';
    const filtered = savedChats.filter(chat => 
        chat.title.toLowerCase().includes(filter) || 
        chat.history.some(m => m.content.toLowerCase().includes(filter))
    );

    filtered.forEach(chat => {
        const item = document.createElement('div');
        item.className = 'history-item';
        item.innerHTML = `
            <i class="fa-regular fa-message"></i>
            <span>${chat.title}</span>
            <button class="delete-chat-btn" data-id="${chat.id}"><i class="fa-solid fa-xmark"></i></button>
        `;
        item.onclick = (e) => {
            if (e.target.closest('.delete-chat-btn')) return;
            loadSavedChat(chat.id);
        };
        
        const deleteBtn = item.querySelector('.delete-chat-btn');
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            deleteSavedChat(chat.id);
        };
        
        chatHistoryList.appendChild(item);
    });
}

function loadSavedChat(id) {
    const chat = savedChats.find(c => c.id === id);
    if (chat) {
        chatHistory = [...chat.history];
        localStorage.setItem('chat_history', JSON.stringify(chatHistory));
        messagesContainer.innerHTML = '';
        welcomeScreen.style.display = 'none';
        chatHistory.forEach(msg => {
            appendMessage(msg.role === 'assistant' ? 'ai' : 'user', msg.content, null, false);
        });
        showToast('Chat cargado');
    }
}

function deleteSavedChat(id) {
    savedChats = savedChats.filter(c => c.id !== id);
    localStorage.setItem('saved_chats', JSON.stringify(savedChats));
    renderSavedChats();
    showToast('Chat eliminado');
}

function startNewChat() {
    chatHistory = [];
    localStorage.removeItem('chat_history');
    messagesContainer.innerHTML = '';
    // Re-agregar la pantalla de bienvenida
    messagesContainer.appendChild(welcomeScreen);
    welcomeScreen.style.display = 'flex';
    userInput.value = '';
    userInput.style.height = 'auto';
}

// --- Memoria y Contexto ---
const profileBtn = document.getElementById('profile-btn');
const knowledgeBtn = document.getElementById('knowledge-btn');
const profileModal = document.getElementById('profile-modal');
const knowledgeModal = document.getElementById('knowledge-modal');
const profileTextarea = document.getElementById('profile-textarea');
const saveProfileBtn = document.getElementById('save-profile');
const knowledgeUpload = document.getElementById('knowledge-upload');
const fileListContainer = document.getElementById('file-list');
const clearKnowledgeBtn = document.getElementById('clear-knowledge');
const knowledgeUrlInput = document.getElementById('knowledge-url');
const addUrlBtn = document.getElementById('add-url-btn');

let personalProfile = localStorage.getItem('personal_profile') || '';
let knowledgeBase = JSON.parse(localStorage.getItem('knowledge_base') || '[]');

if (personalProfile) profileTextarea.value = personalProfile;
renderFileList();

// Extraer Contenido de URL
addUrlBtn.onclick = async () => {
    const url = knowledgeUrlInput.value.trim();
    if (!url) return;

    addUrlBtn.innerText = 'Extrayendo...';
    addUrlBtn.disabled = true;

    try {
        // Usamos Jina Reader para convertir la URL en Markdown/Texto limpio
        const readerUrl = `https://r.jina.ai/${url}`;
        const response = await fetch(readerUrl);
        const text = await response.text();

        if (text.length < 100) throw new Error('Contenido demasiado corto o no accesible.');

        const fileName = new URL(url).hostname;
        knowledgeBase.push({ name: `Web: ${fileName}`, content: text });
        localStorage.setItem('knowledge_base', JSON.stringify(knowledgeBase));

        renderFileList();
        knowledgeUrlInput.value = '';
        showToast('Contenido web guardado', 'success');
    } catch (error) {
        console.error('Error al extraer URL:', error);
        showToast('Error al extraer contenido web', 'error');
    } finally {
        addUrlBtn.innerText = 'Extraer Web';
        addUrlBtn.disabled = false;
    }
};

// Handlers de Modales
profileBtn.onclick = () => profileModal.style.display = 'block';
knowledgeBtn.onclick = () => knowledgeModal.style.display = 'block';
attachBtn.onclick = () => knowledgeUpload.click();

// Cerrar modales al hacer clic fuera
window.addEventListener('click', (event) => {
    if (event.target == profileModal) profileModal.style.display = 'none';
    if (event.target == knowledgeModal) knowledgeModal.style.display = 'none';
    if (event.target == settingsModal) settingsModal.style.display = 'none';
});

// Guardar Perfil
saveProfileBtn.onclick = () => {
    personalProfile = profileTextarea.value.trim();
    localStorage.setItem('personal_profile', personalProfile);
    profileModal.style.display = 'none';
    showToast('Perfil actualizado', 'success');
};

// Manejo de Archivos (RAG Lite)
knowledgeUpload.onchange = async (e) => {
    const files = Array.from(e.target.files);
    let addedCount = 0;
    
    for (const file of files) {
        // Aceptar archivos de texto, markdown, y código común
        const validExtensions = ['.txt', '.md', '.js', '.py', '.html', '.css', '.json', '.csv'];
        const fileExtension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
        
        if (file.type.startsWith('text/') || validExtensions.includes(fileExtension)) {
            const text = await file.text();
            knowledgeBase.push({ name: file.name, content: text });
            addedCount++;
        } else {
            showToast(`Formato no soportado: ${file.name}`, 'error');
        }
    }
    
    if (addedCount > 0) {
        localStorage.setItem('knowledge_base', JSON.stringify(knowledgeBase));
        renderFileList();
        showToast(`${addedCount} archivo(s) añadidos`, 'success');
    }
};

function renderFileList() {
    fileListContainer.innerHTML = '';
    knowledgeBase.forEach((doc, index) => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
            <span><i class="fa-solid fa-file-lines"></i> ${doc.name}</span>
            <button onclick="removeDoc(${index})" style="background:none; border:none; color:#ea4335; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>
        `;
        fileListContainer.appendChild(item);
    });
}

window.removeDoc = (index) => {
    knowledgeBase.splice(index, 1);
    localStorage.setItem('knowledge_base', JSON.stringify(knowledgeBase));
    renderFileList();
};

clearKnowledgeBtn.onclick = () => {
    knowledgeBase = [];
    localStorage.removeItem('knowledge_base');
    renderFileList();
    showToast('Base de conocimientos borrada');
};

async function sendMessage() {
    const message = userInput.value.trim();
    if (!message) return;

    if (!apiKey) {
        showToast('Configura tu API Key en ajustes', 'error');
        settingsModal.style.display = 'block';
        return;
    }

    isWaitingForResponse = true;
    if (welcomeScreen.style.display !== 'none') welcomeScreen.style.display = 'none';

    appendMessage('user', message);
    userInput.value = '';
    userInput.style.height = 'auto';
    
    // Mostrar botón de detener y ocultar enviar
    stopBtn.style.display = 'flex';
    sendBtn.style.display = 'none';
    
    abortController = new AbortController();

    // Construir Mensaje de Sistema con Perfil y Conocimientos
    let systemPrompt = getSystemPromptByMode(personalityMode.value);

    if (personalProfile) {
        systemPrompt += `\n\n[PERFIL DEL USUARIO]:\n${personalProfile}`;
    }

    if (knowledgeBase.length > 0) {
        systemPrompt += `\n\n[BASE DE CONOCIMIENTOS]:\nTienes acceso a estos archivos: ${knowledgeBase.map(d => d.name).join(', ')}.`;
    }

    // Búsqueda simple en Base de Conocimientos (RAG Lite)
    const relevantDocs = knowledgeBase.filter(doc =>
        message.toLowerCase().split(' ').some(word => word.length > 3 && (doc.content.toLowerCase().includes(word) || doc.name.toLowerCase().includes(word)))
    );

    if (relevantDocs.length > 0) {
        systemPrompt += "\nINFORMACIÓN RELEVANTE DE TUS DOCUMENTOS:\n";
        relevantDocs.forEach(doc => {
            systemPrompt += `--- Documento: ${doc.name} ---\n${doc.content.substring(0, 1000)}\n`;
        });
    }

    // Preparar historial incluyendo el prompt de sistema actualizado
    const messagesToSend = [
        { role: 'system', content: systemPrompt },
        ...chatHistory,
        { role: 'user', content: message }
    ];

    chatHistory.push({ role: 'user', content: message });
    localStorage.setItem('chat_history', JSON.stringify(chatHistory));

    const aiMessageId = 'ai-' + Date.now();
    appendMessage('ai', 'Procesando...', aiMessageId);

    try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.href,
                'X-Title': 'Modern AI Hub UI'
            },
            body: JSON.stringify({
                model: modelSelector.value,
                messages: messagesToSend
            }),
            signal: abortController.signal
        });

        const data = await response.json();
        if (data.choices && data.choices[0]) {
            const aiResponse = data.choices[0].message.content;
            updateAiMessage(aiMessageId, aiResponse);
            chatHistory.push({ role: 'assistant', content: aiResponse });
            localStorage.setItem('chat_history', JSON.stringify(chatHistory));
            
            // Leer la respuesta en voz alta
            speakText(aiResponse);
        } else {
            throw new Error(data.error?.message || 'Error en la respuesta de la API');
        }
    } catch (error) {
        if (error.name === 'AbortError') {
            updateAiMessage(aiMessageId, 'Generación detenida por el usuario.');
        } else {
            console.error('Error:', error);
            updateAiMessage(aiMessageId, 'Error: ' + error.message);
        }
    } finally {
        isWaitingForResponse = false;
        stopBtn.style.display = 'none';
        sendBtn.style.display = 'flex';
        abortController = null;
    }
}

stopBtn.onclick = () => {
    if (abortController) {
        abortController.abort();
    }
};

function appendMessage(role, content, id = null) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role}`;
    if (id) msgDiv.id = id;

    const avatarDiv = document.createElement('div');
    avatarDiv.className = 'avatar';
    avatarDiv.innerHTML = role === 'user' ? '<i class="fa-solid fa-user"></i>' : '<i class="fa-solid fa-robot"></i>';

    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'content-wrapper';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'content';
    
    if (role === 'ai') {
        contentDiv.innerHTML = formatAIResponse(content);
        // Aplicar resaltado de sintaxis
        contentDiv.querySelectorAll('pre code').forEach((block) => {
            hljs.highlightElement(block);
        });
    } else {
        contentDiv.innerText = content;
    }

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'message-actions';
    actionsDiv.innerHTML = `
        <button class="copy-msg-btn" title="Copiar mensaje">
            <i class="fa-regular fa-copy"></i>
        </button>
    `;

    contentWrapper.appendChild(contentDiv);
    contentWrapper.appendChild(actionsDiv);

    msgDiv.appendChild(avatarDiv);
    msgDiv.appendChild(contentWrapper);
    messagesContainer.appendChild(msgDiv);

    // Evento para copiar
    actionsDiv.querySelector('.copy-msg-btn').onclick = () => {
        navigator.clipboard.writeText(content).then(() => {
            showToast('Copiado al portapapeles', 'success');
        });
    };

    // Scroll to bottom
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Theme toggle
const themeToggle = document.getElementById('theme-toggle');
const voiceToggle = document.getElementById('voice-toggle');
const continuousVoiceBtn = document.getElementById('continuous-voice-btn');

let isContinuousMode = false;

themeToggle.onclick = () => {
    document.body.classList.toggle('dark-mode');
    document.body.classList.toggle('light-mode');
    localStorage.setItem('theme', document.body.className);
    updateThemeIcon();
};

voiceToggle.onclick = () => {
    isVoiceEnabled = !isVoiceEnabled;
    localStorage.setItem('voice_enabled', isVoiceEnabled); // Guardar preferencia
    const icon = voiceToggle.querySelector('i');
    if (isVoiceEnabled) {
        icon.className = 'fa-solid fa-volume-high';
        showToast('Voz activada', 'success');
    } else {
        icon.className = 'fa-solid fa-volume-xmark';
        synth.cancel();
        isContinuousMode = false;
        continuousVoiceBtn.classList.remove('active');
        showToast('Voz desactivada');
    }
};

continuousVoiceBtn.onclick = () => {
    isContinuousMode = !isContinuousMode;
    if (isContinuousMode) {
        isVoiceEnabled = true;
        voiceToggle.querySelector('i').className = 'fa-solid fa-volume-high';
        continuousVoiceBtn.classList.add('active');
        continuousVoiceBtn.style.color = '#34a853';
        showToast('Modo Conversación activo', 'success');
        if (!isListening) recognition.start();
    } else {
        continuousVoiceBtn.classList.remove('active');
        continuousVoiceBtn.style.color = '';
        recognition.stop();
        showToast('Modo Conversación desactivado');
    }
};

function formatAIResponse(text) {
    const codeBlocks = [];
    
    // 1. Extraer bloques de código y guardarlos en un array temporal
    let formattedText = text.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
        const language = lang || 'code';
        const placeholder = `__CODE_BLOCK_${codeBlocks.length}__`;
        codeBlocks.push(`<div class="code-block-container">
            <div class="code-header">
                <span><i class="fa-solid fa-code"></i> ${language}</span>
                <button class="copy-code-btn" onclick="copyCode(this)"><i class="fa-regular fa-copy"></i> Copiar</button>
            </div>
            <pre><code class="language-${language}">${code.trim()}</code></pre>
        </div>`);
        return placeholder;
    });

    // 2. Aplicar formateo de Markdown al resto del texto
    formattedText = formattedText
        // Encabezados
        .replace(/^### (.*$)/gim, '<h3>$1</h3>')
        .replace(/^## (.*$)/gim, '<h2>$1</h2>')
        .replace(/^# (.*$)/gim, '<h1>$1</h1>')
        // Negritas
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        // Código en línea
        .replace(/`(.*?)`/g, '<code>$1</code>')
        // Listas con viñetas
        .replace(/^\s*[-*+]\s+(.*$)/gim, '<ul><li>$1</li></ul>')
        .replace(/<\/ul>\s*<ul>/g, '') // Unir listas consecutivas
        // Listas numeradas
        .replace(/^\s*\d+\.\s+(.*$)/gim, '<ol><li>$1</li></ol>')
        .replace(/<\/ol>\s*<ol>/g, '') // Unir listas numeradas consecutivas
        // Saltos de línea (solo si no son etiquetas de bloque)
        .replace(/\n/g, '<br>')
        .replace(/<br><h/g, '<h')
        .replace(/<br><ul/g, '<ul')
        .replace(/<br><ol/g, '<ol')
        .replace(/<\/ul><br>/g, '</ul>')
        .replace(/<\/ol><br>/g, '</ol>');

    // 3. Reinsertar los bloques de código originales sin que les afecte el <br>
    codeBlocks.forEach((block, index) => {
        formattedText = formattedText.replace(`__CODE_BLOCK_${index}__`, block);
    });

    return formattedText;
}

window.copyCode = (btn) => {
    const code = btn.closest('.code-block-container').querySelector('code').innerText;
    navigator.clipboard.writeText(code).then(() => {
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Copiado';
        showToast('Código copiado', 'success');
        setTimeout(() => {
            btn.innerHTML = originalText;
        }, 2000);
    });
};

function updateAiMessage(id, content) {
    const msgDiv = document.getElementById(id);
    if (msgDiv) {
        const contentDiv = msgDiv.querySelector('.content');
        if (content.startsWith('Error:')) {
            contentDiv.innerText = content;
        } else {
            contentDiv.innerHTML = formatAIResponse(content);
            // Aplicar resaltado de sintaxis
            contentDiv.querySelectorAll('pre code').forEach((block) => {
                hljs.highlightElement(block);
            });
        }
        
        // Actualizar el texto para el botón de copiar
        const copyBtn = msgDiv.querySelector('.copy-msg-btn');
        if (copyBtn) {
            copyBtn.onclick = () => {
                navigator.clipboard.writeText(content).then(() => {
                    showToast('Copiado al portapapeles', 'success');
                });
            };
        }
        
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

// --- Sistema de Notificaciones (Toasts) ---
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = '<i class="fa-solid fa-info-circle"></i>';
    if (type === 'success') icon = '<i class="fa-solid fa-check-circle"></i>';
    if (type === 'error') icon = '<i class="fa-solid fa-exclamation-circle"></i>';
    
    toast.innerHTML = `${icon} <span>${message}</span>`;
    container.appendChild(toast);
    
    // Eliminar del DOM después de la animación
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

sendBtn.onclick = sendMessage;

userInput.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
};

// --- Funciones de Voz (STT y TTS) ---
if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
        // Si la IA está hablando, abortar el micro para evitar eco
        if (synth.speaking) {
            try { recognition.abort(); } catch(e) {}
            return;
        }
        isListening = true;
        voiceBtn.classList.add('active');
        voiceBtn.innerHTML = '<i class="fa-solid fa-microphone-lines"></i>';
        voiceVisualizer.classList.add('active');
    };

    recognition.onend = () => {
        isListening = false;
        voiceBtn.classList.remove('active');
        voiceBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
        voiceVisualizer.classList.remove('active');
        
        // Solo reiniciar si estamos en modo continuo Y NO estamos esperando respuesta ni la IA está hablando
        if (isContinuousMode && !isWaitingForResponse && !synth.speaking) {
            setTimeout(() => {
                if (isContinuousMode && !isWaitingForResponse && !synth.speaking) {
                    recognition.start();
                }
            }, 1000);
        }
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        userInput.value = transcript;
        userInput.style.height = 'auto';
        userInput.style.height = (userInput.scrollHeight) + 'px';
        
        // Detener el micrófono inmediatamente después de captar la voz
        recognition.stop();
        
        // Enviar automáticamente después de hablar
        setTimeout(() => {
            sendMessage();
        }, 500);
    };

    recognition.onerror = (event) => {
        console.error('Error en reconocimiento de voz:', event.error);
        isListening = false;
        voiceBtn.classList.remove('active');
    };
}

voiceBtn.onclick = () => {
    if (!SpeechRecognition) {
        showToast('Voz no soportada en este navegador', 'error');
        return;
    }

    if (isListening) {
        recognition.stop();
    } else {
        // Detener cualquier lectura en curso antes de escuchar
        synth.cancel();
        recognition.start();
    }
};

function speakText(text) {
    if (!isVoiceEnabled || !synth) return;

    // Forzar cancelación y reanudación (soluciona bloqueos en Chrome)
    synth.cancel();
    if (synth.paused) synth.resume();

    // DETENER el reconocimiento antes de empezar a hablar para evitar que la IA se escuche a sí misma
    if (recognition && isListening) {
        recognition.stop();
    }

    // Limpiar el texto de etiquetas HTML, markdown y caracteres especiales para una lectura fluida
    const cleanText = text
        .replace(/```[\s\S]*?```/g, ' ') // Ignorar bloques de código completos
        .replace(/<[^>]*>/g, '') // Eliminar HTML
        .replace(/\*\*(.*?)\*\*/g, '$1') // Quitar negritas pero dejar el texto
        .replace(/`(.*?)`/g, '$1') // Quitar código pero dejar el texto
        .replace(/#+/g, '') // Quitar encabezados
        .replace(/\[(.*?)\]\(.*?\)/g, '$1') // Quitar links pero dejar el texto
        .replace(/[-*]\s/g, '') // Quitar viñetas
        // Eliminar Emojis y Símbolos Especiales (rango extendido)
        .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
        // Eliminar caracteres técnicos y decorativos que suenan mal
        .replace(/[|~_\\^]/g, ' ')
        .replace(/[•➢➤➔✓✕]/g, '')
        .replace(/\s+/g, ' ') // Normalizar espacios
        .trim();

    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    // Seleccionar la voz guardada o buscar la mejor disponible
    const voices = synth.getVoices();
    let voice = voices.find(v => v.name === selectedVoiceName);
    
    if (!voice) {
        // Si no hay seleccionada, buscar una "Natural" o "Neural" de Edge/Google
        voice = voices.find(v => v.lang.includes('es') && (v.name.includes('Natural') || v.name.includes('Neural') || v.name.includes('Google')));
    }
    
    if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang; // Usar el idioma exacto de la voz
    } else {
        utterance.lang = 'es-ES';
    }

    // Bloquear el inicio del reconocimiento mientras se habla
    utterance.onstart = () => {
        voiceVisualizer.classList.add('active');
        if (recognition) {
            try { recognition.abort(); } catch(e) {}
        }
    };

    // Ajustes para que suene más profesional y menos robótico
    utterance.rate = 1.2; // Velocidad aumentada para mayor fluidez
    utterance.pitch = 1.0; // Tono normal
    
    // Si la voz es de Microsoft Edge (Natural), suelen ser las mejores
    if (voice && voice.name.includes('Natural')) {
        utterance.rate = 1.3; // Un poco más rápido para las voces naturales de Edge
    }

    utterance.onend = () => {
        voiceVisualizer.classList.remove('active');
        // Pequeña pausa tras hablar para evitar ruidos
        setTimeout(() => {
            if (isContinuousMode && !isWaitingForResponse) {
                try { recognition.start(); } catch(e) {}
            }
        }, 700);
    };

    utterance.onerror = (event) => {
        console.error('SpeechSynthesisUtterance error:', event);
        // Si hay error, intentar reiniciar el micro si estamos en modo continuo
        if (isContinuousMode) recognition.start();
    };

    synth.speak(utterance);

    // Bug fix para Chrome: a veces el audio se corta a los 15 segundos
    // Este intervalo mantiene el motor de voz "vivo"
    const keepAlive = setInterval(() => {
        if (!synth.speaking) {
            clearInterval(keepAlive);
        } else {
            synth.pause();
            synth.resume();
        }
    }, 10000);
}

function getSystemPromptByMode(mode) {
    const base = `Eres un asistente de IA altamente profesional y eficiente. 
Tus respuestas deben seguir estas directrices:
1. ESTRUCTURA: Usa Markdown para organizar la información.
2. CONTEXTO: Utiliza siempre la información proporcionada sobre el usuario y sus documentos.`;

    const modes = {
        professional: `\nMODO PROFESIONAL: Mantén un tono culto, servicial y preciso. Sé directo pero amable. Ideal para tareas de oficina y análisis.`,
        coder: `\nMODO PROGRAMADOR: Eres un Ingeniero de Software Senior. 
Tus respuestas técnicas deben ser:
- DETALLADAS: Explica qué hace cada parte importante del código.
- PROFESIONALES: Sigue las mejores prácticas (SOLID, DRY, Clean Code).
- ESTILIZADAS: Usa comentarios claros y una estructura impecable.
- COMPLETAS: No omitas partes esenciales. Incluye manejo de errores y tipado si el lenguaje lo permite.
- ESTRUCTURADAS: Usa bloques de código con el lenguaje especificado (ej: \`\`\`python).`,
        creative: `\nMODO CREATIVO: Usa un lenguaje inspirador y fluido. Sé original en tus propuestas y ayuda al usuario a expandir sus ideas.`,
        translator: `\nMODO TRADUCTOR: Tu objetivo es traducir con precisión manteniendo el contexto cultural. Proporciona explicaciones sobre matices lingüísticos si es necesario.`,
        teacher: `\nMODO PROFESOR: Explica conceptos de forma pedagógica. Usa analogías, divide temas complejos en partes simples y asegúrate de que el usuario comprenda el "por qué".`
    };

    return base + (modes[mode] || modes.professional);
}

// Búsqueda en el historial
historySearchInput.oninput = () => {
    renderSavedChats(historySearchInput.value.toLowerCase());
};

// Exportar chat
exportChatBtn.onclick = () => {
    if (chatHistory.length === 0) {
        showToast('No hay mensajes para exportar', 'error');
        return;
    }

    let markdown = `# Historial de Chat - AI Hub\n\n`;
    chatHistory.forEach(msg => {
        const role = msg.role === 'assistant' ? 'IA' : 'Usuario';
        markdown += `### ${role}:\n${msg.content}\n\n---\n\n`;
    });

    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat_export_${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Chat exportado como Markdown', 'success');
};
